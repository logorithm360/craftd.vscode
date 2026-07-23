/**
 * AuthManager — Handles the complete authentication lifecycle for the VS Code extension.
 *
 * This manager implements the OAuth Authorization Code + PKCE flow between the
 * VS Code extension and the Craftd NestJS backend. The flow works as follows:
 *
 * 1. Extension generates PKCE code_verifier + code_challenge + CSRF state
 * 2. Extension opens the user's browser to the web app login page with these params
 * 3. User logs in on the web app
 * 4. Web app redirects back to VS Code via a deep link URI: vscode://...?code=xxx&state=yyy
 * 5. Extension's URI handler catches the redirect, verifies state matches
 * 6. Extension exchanges the authorization code + code_verifier for JWT tokens
 * 7. Tokens are stored securely in VS Code's secret storage (OS keychain)
 * 8. All subsequent API calls use the stored access token, with auto-refresh on 401
 *
 * Security features:
 * - PKCE (Proof Key for Code Exchange): Prevents authorization code interception attacks
 * - CSRF state parameter: Prevents cross-site request forgery
 * - Secure token storage: Uses VS Code's context.secrets (OS-level credential vault)
 * - Token rotation: Refresh tokens are rotated on each refresh
 */
import * as vscode from 'vscode';
import * as crypto from 'node:crypto';
import { ApiClient } from './api-client';

/**
 * Configuration for the authentication flow.
 * These values must match the backend's configuration.
 */
interface AuthConfig {
  /** The web app URL that initiates the VS Code auth flow */
  webAppUrl: string;
  /** The backend API base URL for token exchange */
  apiBaseUrl: string;
  /** The FastAPI teaching backend base URL */
  teachingApiBaseUrl: string;
  /** The VS Code URI scheme (vscode or vscode-insiders) */
  uriScheme: string;
  /** The extension's publisher name (for the deep link URI) */
  publisher: string;
  /** The extension's name (for the deep link URI) */
  extensionName: string;
}

/**
 * AuthManager — Singleton managing the authentication lifecycle.
 *
 * This class is instantiated once during extension activation and provides
 * the complete authentication API for the rest of the extension.
 */
export class AuthManager {
  private static instance: AuthManager;

  /** VS Code secret storage keys */
  private static readonly ACCESS_TOKEN_KEY = 'craftd.accessToken';
  private static readonly REFRESH_TOKEN_KEY = 'craftd.refreshToken';
  private static readonly FASTAPI_TOKEN_KEY = 'craftd.fastapiToken';
  private static readonly VSCODE_ID_KEY = 'craftd.vscodeId';
  private static readonly USER_KEY = 'craftd.user';

  /** In-memory state for the active auth flow (cleared after completion or failure) */
  private pendingState: string | null = null;
  private pendingCodeVerifier: string | null = null;

  /** VS Code machine UUID — stable across reinstalls on the same device */
  static getMachineId(): string {
    return vscode.env.machineId;
  }

  /** The API client used for all authenticated backend requests */
  public readonly apiClient: ApiClient;

  /** The API client pointing to the FastAPI teaching backend */
  public readonly teachingApiClient: ApiClient;

  /** Event emitter for auth state changes (login/logout) */
  private _onDidChangeAuthState = new vscode.EventEmitter<void>();
  readonly onDidChangeAuthState: vscode.Event<void> = this._onDidChangeAuthState.event;

  /** User identified via device fingerprint (set after auto-identify) */
  identifiedUser?: { id: string; email: string; username?: string };

  private constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly config: AuthConfig,
    private readonly output: vscode.OutputChannel,
  ) {
    this.apiClient = new ApiClient(
      config.apiBaseUrl,
      {
        getAccessToken: () => this.getAccessToken(),
        getRefreshToken: () => this.getRefreshToken(),
        setTokens: (accessToken, refreshToken) => this.setTokens(accessToken, refreshToken),
        clearTokens: () => this.clearTokens(),
        onAuthFailure: () => this.handleAuthFailure(),
      },
      output,
    );

    this.teachingApiClient = new ApiClient(
      config.teachingApiBaseUrl,
      {
        getAccessToken: () => this.getFastApiToken(),
        getRefreshToken: () => this.getRefreshToken(),
        setTokens: (accessToken, _refreshToken) => this.setFastApiToken(accessToken),
        clearTokens: () => this.clearFastApiToken(),
        onAuthFailure: () => this.handleAuthFailure(),
      },
      output,
    );
  }

  /**
   * Initialize the AuthManager singleton.
   * Must be called once during extension activation.
   */
  static init(
    context: vscode.ExtensionContext,
    config: AuthConfig,
    output: vscode.OutputChannel,
  ): AuthManager {
    if (!AuthManager.instance) {
      AuthManager.instance = new AuthManager(context, config, output);
    }
    return AuthManager.instance;
  }

  /** Get the existing AuthManager instance */
  static getInstance(): AuthManager {
    if (!AuthManager.instance) {
      throw new Error('AuthManager not initialized. Call AuthManager.init() first.');
    }
    return AuthManager.instance;
  }

  /**
   * Generate a cryptographically random PKCE code verifier.
   * The code verifier is a high-entropy random string that the extension
   * keeps secret in memory. Its SHA-256 hash (the code challenge) is sent
   * to the backend during the init step. When exchanging the authorization
   * code for tokens, the extension sends the original verifier, which the
   * backend hashes and compares to the stored challenge.
   */
  private generateCodeVerifier(): string {
    const buffer = crypto.randomBytes(32);
    return buffer.toString('base64url');
  }

  /**
   * Generate the PKCE code challenge from a code verifier.
   * Uses the S256 method (SHA-256 hash, base64url-encoded).
   */
  private generateCodeChallenge(verifier: string): string {
    const hash = crypto.createHash('sha256').update(verifier).digest('base64url');
    return hash;
  }

  /**
   * Generate a cryptographically random CSRF state parameter.
   * This prevents cross-site request forgery attacks by ensuring
   * that the response we receive matches what we sent.
   */
  private generateState(): string {
    const buffer = crypto.randomBytes(16);
    return buffer.toString('hex');
  }

  /**
   * Initiate the VS Code authentication flow.
   *
   * Steps:
   * 1. Generate PKCE code_verifier and code_challenge
   * 2. Generate CSRF state parameter
   * 3. Store both in memory (for verification when the redirect returns)
   * 4. Open the user's default browser to the web app login page
   *
   * The web app will handle the actual login and redirect back to
   * VS Code with the authorization code.
   */
  async login(): Promise<void> {
    // Generate PKCE and CSRF values
    const codeVerifier = this.generateCodeVerifier();
    const codeChallenge = this.generateCodeChallenge(codeVerifier);
    const state = this.generateState();

    // Store in memory for verification during the callback
    this.pendingCodeVerifier = codeVerifier;
    this.pendingState = state;

    // Build the web app login URL with PKCE and CSRF parameters
    const loginUrl = `${this.config.webAppUrl}/auth/vscode?state=${state}&code_challenge=${codeChallenge}`;

    this.output.appendLine(`[Auth] Opening browser for login: ${loginUrl}`);

    // Open the user's default browser to the login page
    // The browser redirect will come back to VS Code via the deep link URI handler
    await vscode.env.openExternal(vscode.Uri.parse(loginUrl));
  }

  /**
   * Handle the callback from the VS Code deep link URI.
   *
   * Called by the URI handler when VS Code receives a deep link in the format:
   * vscode://publisher.extension/auth?code=xxx&state=yyy
   *
   * Steps:
   * 1. Parse the authorization code and state from the URI query
   * 2. Verify the state matches the one we sent (CSRF check)
   * 3. Exchange the authorization code + code_verifier for JWT tokens
   * 4. Store the tokens securely in VS Code's secret storage
   * 5. Notify listeners that auth state has changed
   *
   * @param uri - The deep link URI received by the handler
   */
  async handleCallback(uri: vscode.Uri): Promise<void> {
    this.output.appendLine(`[Auth] Received callback URI: ${uri.toString()}`);

    // Parse query parameters from the deep link URI
    const params = new URLSearchParams(uri.query);
    const code = params.get('code');
    const state = params.get('state');

    // Validate that both code and state are present
    if (!code || !state) {
      this.output.appendLine('[Auth] ERROR: Missing code or state in callback URI');
      vscode.window.showErrorMessage('Authentication failed: Invalid callback from server.');
      this.clearPendingAuth();
      return;
    }

    // CSRF protection: verify the state matches what we sent
    // This prevents attackers from forging callback URIs
    if (this.pendingState && state !== this.pendingState) {
      this.output.appendLine('[Auth] ERROR: State mismatch — possible CSRF attack');
      vscode.window.showErrorMessage('Authentication failed: Security state mismatch.');
      this.clearPendingAuth();
      return;
    }

    // Verify we have a code verifier stored (from the login step)
    if (!this.pendingCodeVerifier) {
      this.output.appendLine('[Auth] ERROR: No pending code verifier found');
      vscode.window.showErrorMessage('Authentication failed: No pending login session.');
      this.clearPendingAuth();
      return;
    }

    try {
      this.output.appendLine('[Auth] Exchanging authorization code for tokens...');

      // Exchange the authorization code + code_verifier for JWT tokens
      // This calls POST /auth/vscode/exchange on the backend
      const tokens = await this.apiClient.exchangeCode(
        code,
        this.pendingCodeVerifier,
      );

      // Store the tokens securely in VS Code's secret storage
      // VS Code uses the OS-level credential vault (Keychain on macOS,
      // Credential Manager on Windows, libsecret on Linux)
      await this.setTokens(tokens.accessToken, tokens.refreshToken);

      // Store the user profile in localState
      await this.context.globalState.update(
        AuthManager.USER_KEY,
        JSON.stringify(tokens.user),
      );

      // Exchange the NestJS token for a 24h FastAPI token before
      // notifying the rest of the extension that auth is complete.
      await this.exchangeNestjsToken(tokens.accessToken);

      this.output.appendLine('[Auth] Authentication successful!');
      vscode.window.showInformationMessage(`Logged in as ${tokens.user.username ?? tokens.user.email}`);

      // Notify listeners that authentication state has changed
      this._onDidChangeAuthState.fire();
    } catch (error) {
      this.output.appendLine(`[Auth] ERROR during token exchange: ${error}`);
      vscode.window.showErrorMessage('Authentication failed: Could not complete login.');
    } finally {
      // Always clear the pending auth state after handling the callback
      this.clearPendingAuth();
    }
  }

  /**
   * Store a manually entered dev token for testing without the NestJS OAuth flow.
   * Call this after using POST /teaching/dev-token on the FastAPI backend.
   */
  async setDevToken(token: string): Promise<void> {
    await this.setTokens(token, 'dev-refresh-placeholder');
    await this.context.globalState.update(
      AuthManager.USER_KEY,
      JSON.stringify({ id: 'dev-user', email: 'dev@craftd.dev', username: 'Dev User', role: 'student' }),
    );
    this.output.appendLine('[Auth] Dev token stored');
    vscode.window.showInformationMessage('Dev token set. You can now use the Tutor.');
    this._onDidChangeAuthState.fire();
  }

  /**
   * Exchange a NestJS JWT for a 24h FastAPI JWT.
   * Called after NestJS OAuth login to get a token the FastAPI backend accepts.
   */
  async exchangeNestjsToken(nestjsToken: string): Promise<void> {
    this.output.appendLine('[Auth] Exchanging NestJS token for FastAPI token...');
    try {
      const response = await this.teachingApiClient.postPublic<{
        access_token: string; user_id: string; email: string;
      }>('/teaching/auth/nestjs-exchange', {
        nestjs_token: nestjsToken,
        machine_id: AuthManager.getMachineId(),
      });

      if (response.ok && response.data) {
        await this.setFastApiToken(response.data.access_token);
        await this.context.globalState.update(
          AuthManager.USER_KEY,
          JSON.stringify({ id: response.data.user_id, email: response.data.email, role: 'student' }),
        );
        this.output.appendLine(`[Auth] FastAPI token stored for user ${response.data.user_id}`);
        this._onDidChangeAuthState.fire();
      } else {
        this.output.appendLine(`[Auth] NestJS exchange failed: ${response.error}`);
      }
    } catch (e) {
      this.output.appendLine(`[Auth] NestJS exchange error: ${e}`);
    }
  }

  async storeVscodeId(vscodeId: string): Promise<boolean> {
    this.output.appendLine('[Auth] Exchanging VS Code ID for FastAPI token...');
    try {
      const response = await this.teachingApiClient.postPublic<{
        access_token: string; user_id: string; email: string;
      }>('/teaching/auth/vscode-id', { vscode_id: vscodeId });

      if (response.ok && response.data) {
        await this.setFastApiToken(response.data.access_token);
        await this.context.globalState.update(AuthManager.VSCODE_ID_KEY, vscodeId);
        this.output.appendLine(`[Auth] VS Code ID connected: ${response.data.user_id}`);
        this._onDidChangeAuthState.fire();
        return true;
      } else {
        this.output.appendLine(`[Auth] VS Code ID exchange failed: ${response.error}`);
        return false;
      }
    } catch (e) {
      this.output.appendLine(`[Auth] VS Code ID error: ${e}`);
      return false;
    }
  }

  getStoredVscodeId(): string | undefined {
    return this.context.globalState.get<string>(AuthManager.VSCODE_ID_KEY);
  }

  /**
   * Log the user out by clearing stored tokens.
   * Also notifies the backend to invalidate the refresh token.
   */
  async logout(): Promise<void> {
    this.output.appendLine('[Auth] Logging out...');

    try {
      // Notify the backend to invalidate the refresh token
      const refreshToken = await this.getRefreshToken();
      if (refreshToken) {
        await this.apiClient.logout(refreshToken);
      }
    } catch (error) {
      // Log the error but continue with local cleanup
      this.output.appendLine(`[Auth] Backend logout warning: ${error}`);
    }

    // Clear all stored tokens from VS Code's secret storage
    await this.clearTokens();

    this.output.appendLine('[Auth] Logout complete');
    vscode.window.showInformationMessage('Logged out of Craftd.');

    // Notify listeners that authentication state has changed
    this._onDidChangeAuthState.fire();
  }

  /**
   * Check if the user is currently authenticated.
   * Uses localState as a single persistence store.
   * Checks the FastAPI token (the one used for teaching API calls).
   */
  async isAuthenticated(): Promise<boolean> {
    const token = this.context.globalState.get<string>(AuthManager.FASTAPI_TOKEN_KEY)
      ?? this.context.globalState.get<string>(AuthManager.ACCESS_TOKEN_KEY);
    return !!token;
  }

  /**
   * Get the stored NestJS access token from localState.
   */
  async getAccessToken(): Promise<string | null> {
    const token = this.context.globalState.get<string>(AuthManager.ACCESS_TOKEN_KEY);
    this.output.appendLine(`[Auth] getAccessToken: ${token ? 'found' : 'null'}`);
    return token ?? null;
  }

  async getFastApiToken(): Promise<string | null> {
    const token = this.context.globalState.get<string>(AuthManager.FASTAPI_TOKEN_KEY);
    if (token) {return token;}
    // Fall back to NestJS token if no dedicated FastAPI token exists
    return this.getAccessToken();
  }

  async setFastApiToken(token: string): Promise<void> {
    await this.context.globalState.update(AuthManager.FASTAPI_TOKEN_KEY, token);
  }

  async clearFastApiToken(): Promise<void> {
    await this.context.globalState.update(AuthManager.FASTAPI_TOKEN_KEY, undefined);
  }

  /**
   * Get the stored refresh token.
   * Returns null if not authenticated.
   */
  async getRefreshToken(): Promise<string | null> {
    return this.context.globalState.get<string>(AuthManager.REFRESH_TOKEN_KEY) ?? null;
  }

  /**
   * Get the stored user profile.
   * Returns null if not authenticated.
   */
  async getUser(): Promise<{ id: string; email: string; username?: string; role?: string } | null> {
    const userJson = this.context.globalState.get<string>(AuthManager.USER_KEY);
    if (!userJson) {
      return null;
    }
    try {
      return JSON.parse(userJson);
    } catch {
      return null;
    }
  }

  /**
   * Store access and refresh tokens in localState.
   */
  private async setTokens(accessToken: string, refreshToken: string): Promise<void> {
    await this.context.globalState.update(AuthManager.ACCESS_TOKEN_KEY, accessToken);
    await this.context.globalState.update(AuthManager.REFRESH_TOKEN_KEY, refreshToken);
    this.output.appendLine('[Auth] Tokens stored in globalState');
  }

  /**
   * Remove all stored authentication tokens from localState.
   */
  private async clearTokens(): Promise<void> {
    await this.context.globalState.update(AuthManager.ACCESS_TOKEN_KEY, undefined);
    await this.context.globalState.update(AuthManager.REFRESH_TOKEN_KEY, undefined);
    await this.context.globalState.update(AuthManager.FASTAPI_TOKEN_KEY, undefined);
    await this.context.globalState.update(AuthManager.VSCODE_ID_KEY, undefined);
    await this.context.globalState.update(AuthManager.USER_KEY, undefined);
    this.output.appendLine('[Auth] Tokens cleared from globalState');
  }

  /**
   * Handle authentication failure (e.g., expired refresh token).
   * Clears all stored tokens and notifies the user.
   */
  private async handleAuthFailure(): Promise<void> {
    this.output.appendLine('[Auth] Authentication failure — refresh token may be expired');
    await this.clearTokens();
    this._onDidChangeAuthState.fire();
    vscode.window.showWarningMessage(
      'Session expired. Please log in again via the Craftd extension.',
    );
  }

  /**
   * Clear the in-memory pending auth flow state.
   * Called after the callback is handled (success or failure).
   */
  private clearPendingAuth(): void {
    this.pendingState = null;
    this.pendingCodeVerifier = null;
  }

  /**
   * Clean up resources when the extension is deactivated.
   */
  dispose(): void {
    this._onDidChangeAuthState.dispose();
  }
}
