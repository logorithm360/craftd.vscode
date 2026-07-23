import * as vscode from 'vscode';
import { hostname } from 'node:os';

/**
 * ApiClient — HTTP client with automatic JWT token refresh.
 *
 * This client wraps all API calls to the Craftd backend with transparent
 * authentication handling:
 *
 * - Automatically attaches the Bearer token to all requests
 * - On 401 responses, attempts to refresh the token using the refresh token
 * - If refresh succeeds, retries the original request with the new token
 * - If refresh fails, clears all tokens and triggers auth failure
 * - Uses a mutex to prevent concurrent refresh attempts (race condition safety)
 *
 * The API client is tightly coupled with the AuthManager through a
 * TokenStore interface, allowing it to read/write tokens without
 * being coupled to VS Code's secret storage API directly.
 */

/**
 * Interface for the token storage backend.
 * Implemented by AuthManager using VS Code's context.secrets.
 */
export interface TokenStore {
  getAccessToken(): Promise<string | null>;
  getRefreshToken(): Promise<string | null>;
  setTokens(accessToken: string, refreshToken: string): Promise<void>;
  clearTokens(): Promise<void>;
  onAuthFailure(): Promise<void>;
}

/** Response from the POST /auth/vscode/exchange endpoint */
interface ExchangeCodeResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    username?: string;
    role?: string;
  };
}

/** Minimal response wrapper for API calls */
interface ApiResponse<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
}

export class ApiClient {
  /** Mutex lock to prevent concurrent token refresh requests */
  private refreshMutex: boolean = false;

  constructor(
    private readonly baseUrl: string,
    private readonly tokenStore: TokenStore,
    private readonly output: vscode.OutputChannel,
  ) {}

  /**
   * Exchange an authorization code + PKCE verifier for JWT tokens.
   *
   * Called after the URI handler receives the authorization code from
   * the web app redirect. This is the final step of the OAuth flow.
   *
   * @param code - The authorization code from the redirect
   * @param codeVerifier - The PKCE code verifier (generated during login)
   */
  async exchangeCode(
    code: string,
    codeVerifier: string,
  ): Promise<ExchangeCodeResponse> {
    const response = await this.rawFetch<ExchangeCodeResponse>(
      `/auth/vscode/exchange`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authorizationCode: code,
          codeVerifier,
          deviceName: this.getDeviceName(),
          platform: this.getPlatform(),
        }),
      },
    );

    if (!response.ok || !response.data) {
      throw new Error(response.error ?? 'Failed to exchange authorization code');
    }

    return response.data;
  }

  /**
   * Log out by invalidating the refresh token on the backend.
   * Sends the access token in the Authorization header (JwtAuthGuard).
   *
   * @param _refreshToken - The refresh token to invalidate (unused; auth is via token header)
   */
  async logout(_refreshToken: string): Promise<void> {
    // Fire-and-forget: best-effort attempt to invalidate the session
    try {
      await this.post('/auth/vscode/logout');
    } catch (error) {
      // Log the error but don't throw — local cleanup happens regardless
      this.output.appendLine(`[ApiClient] Logout request failed: ${error}`);
    }
  }

  /**
   * Identify a returning user by their device fingerprint.
   * Calls the public identify endpoint (no JWT required).
   */
  async identify(
    machineId: string,
  ): Promise<ApiResponse<{ found: boolean; user?: { id: string; email: string; username?: string } }>> {
    return this.rawFetch('/auth/vscode/identify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ machineId }),
    });
  }

  /**
   * Make an unauthenticated POST request (public endpoints).
   */
  async postPublic<T>(path: string, body?: unknown): Promise<ApiResponse<T>> {
    return this.rawFetch<T>(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  /**
   * Associate the current device with the authenticated user.
   * Requires a valid JWT.
   */
  async associateDevice(
    machineId: string,
  ): Promise<ApiResponse<{ associated: boolean; device_id: string; action: string }>> {
    return this.authenticatedFetch('/devices/associate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ machineId, deviceName: this.getDeviceName(), platform: this.getPlatform() }),
    });
  }

  /**
   * Make an authenticated GET request.
   * Automatically handles token refresh on 401.
   */
  async get<T>(path: string): Promise<ApiResponse<T>> {
    return this.authenticatedFetch<T>(path, { method: 'GET' });
  }

  /**
   * Make an authenticated POST request.
   * Automatically handles token refresh on 401.
   */
  async post<T>(path: string, body?: unknown): Promise<ApiResponse<T>> {
    return this.authenticatedFetch<T>(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  /**
   * Make an authenticated PUT request.
   * Automatically handles token refresh on 401.
   */
  async put<T>(path: string, body?: unknown): Promise<ApiResponse<T>> {
    return this.authenticatedFetch<T>(path, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  /**
   * Make an authenticated DELETE request.
   * Automatically handles token refresh on 401.
   */
  async delete<T>(path: string): Promise<ApiResponse<T>> {
    return this.authenticatedFetch<T>(path, { method: 'DELETE' });
  }

  /**
   * Make an authenticated fetch request with automatic token refresh.
   *
   * If the request returns a 401 status, this method:
   * 1. Attempts to refresh the token (POST /auth/vscode/refresh)
   * 2. If refresh succeeds, retries the original request with the new token
   * 3. If refresh fails, clears tokens and triggers auth failure
   *
   * A mutex prevents multiple concurrent refresh attempts (e.g., if multiple
   * API calls fail with 401 simultaneously, only one refresh call is made).
   */
  private async authenticatedFetch<T>(
    path: string,
    init: RequestInit,
  ): Promise<ApiResponse<T>> {
    // Attempt the request with the current access token
    let response = await this.fetchWithToken<T>(path, init);

    // If we got a 401, try to refresh the token and retry
    if (response.status === 401) {
      const refreshed = await this.tryRefreshToken();

      if (refreshed) {
        // Retry the original request with the new access token
        response = await this.fetchWithToken<T>(path, init);
      } else {
        // Refresh failed — clear tokens and notify
        await this.tokenStore.clearTokens();
        await this.tokenStore.onAuthFailure();
      }
    }

    return response;
  }

  /**
   * Execute a fetch request with the current Bearer token attached.
   */
  private async fetchWithToken<T>(
    path: string,
    init: RequestInit,
  ): Promise<ApiResponse<T>> {
    const token = await this.tokenStore.getAccessToken();
    const headers = new Headers(init.headers);

    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    return this.rawFetch<T>(path, {
      ...init,
      headers,
    });
  }

  /**
   * Attempt to refresh the JWT tokens.
   *
   * Uses a mutex to prevent concurrent refresh calls.
   * If the mutex is held by another caller, we wait briefly.
   *
   * @returns true if the refresh was successful
   */
  private async tryRefreshToken(): Promise<boolean> {
    // If another refresh is in progress, wait briefly for it to complete
    if (this.refreshMutex) {
      this.output.appendLine('[ApiClient] Refresh already in progress, waiting...');
      for (let i = 0; i < 50; i++) {
        await this.sleep(100);
        if (!this.refreshMutex) {
          // Another caller completed the refresh, check if we have a new token
          const token = await this.tokenStore.getAccessToken();
          return token !== null;
        }
      }
      // Timed out waiting for the other refresh
      this.output.appendLine('[ApiClient] Timed out waiting for concurrent refresh');
      return false;
    }

    // Acquire the mutex
    this.refreshMutex = true;

    try {
      const refreshToken = await this.tokenStore.getRefreshToken();

      if (!refreshToken) {
        this.output.appendLine('[ApiClient] No refresh token available');
        return false;
      }

      this.output.appendLine('[ApiClient] Attempting token refresh...');

      const response = await this.rawFetch<{
        accessToken: string;
        refreshToken: string;
      }>('/auth/vscode/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (response.ok && response.data) {
        this.output.appendLine('[ApiClient] Token refresh successful');
        await this.tokenStore.setTokens(
          response.data.accessToken,
          response.data.refreshToken,
        );
        return true;
      }

      // Refresh failed — token may be expired or invalidated
      this.output.appendLine(
        `[ApiClient] Token refresh failed (${response.status}): ${response.error}`,
      );
      return false;
    } catch (error) {
      this.output.appendLine(`[ApiClient] Token refresh error: ${error}`);
      return false;
    } finally {
      // Release the mutex
      this.refreshMutex = false;
    }
  }

  /**
   * Low-level fetch wrapper that handles JSON parsing and error normalization.
   * Does NOT handle authentication — that's the job of `authenticatedFetch`.
   */
  private async rawFetch<T>(
    path: string,
    init: RequestInit,
  ): Promise<ApiResponse<T>> {
    const url = `${this.baseUrl}${path}`;

    try {
      const response = await fetch(url, init);
      let data: T | null = null;
      let error: string | undefined;

      try {
        const body = (await response.json()) as Record<string, unknown>;

        if (response.ok) {
          data = body as T;
        } else {
          error =
            (body.message as string) ??
            (body.error as string) ??
            JSON.stringify(body);
        }
      } catch {
        // Response body is not JSON
        error = response.statusText || `HTTP ${response.status}`;
      }

      return {
        ok: response.ok,
        status: response.status,
        data,
        error,
      };
    } catch (error) {
      return {
        ok: false,
        status: 0,
        data: null,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Get a human-readable device name (e.g., "My-PC" or "John's MacBook Pro").
   */
  private getDeviceName(): string {
    return hostname();
  }

  /**
   * Get the platform identifier (win32, darwin, linux).
   */
  private getPlatform(): string {
    return process.platform;
  }

  /** Utility: sleep for a given number of milliseconds */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
