/**
 * AuthManager — Handles authentication for the VS Code extension.
 *
 * Flow:
 * 1. User copies their VS Code ID from the web app Settings page
 * 2. User pastes the VS Code ID in the extension
 * 3. Extension exchanges it for a FastAPI JWT via POST /teaching/auth/vscode-id
 * 4. JWT stored in VS Code's secret storage
 * 5. All subsequent API calls use the stored token
 */
import * as vscode from 'vscode';
import { ApiClient } from './api-client';

interface AuthConfig {
  /** The FastAPI teaching backend base URL */
  teachingApiBaseUrl: string;
}

/**
 * AuthManager — Singleton managing authentication for VS Code <-> FastAPI.
 */
export class AuthManager {
  private static instance: AuthManager;

  private static readonly ACCESS_TOKEN_KEY = 'craftd.accessToken';
  private static readonly REFRESH_TOKEN_KEY = 'craftd.refreshToken';
  private static readonly USER_KEY = 'craftd.user';

  /** The API client pointing to the FastAPI teaching backend */
  public readonly teachingApiClient: ApiClient;

  private _onDidChangeAuthState = new vscode.EventEmitter<void>();
  readonly onDidChangeAuthState: vscode.Event<void> = this._onDidChangeAuthState.event;

  private constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly config: AuthConfig,
    private readonly output: vscode.OutputChannel,
  ) {
    this.teachingApiClient = new ApiClient(
      config.teachingApiBaseUrl,
      {
        getAccessToken: () => this.getAccessToken(),
        getRefreshToken: () => this.getRefreshToken(),
        setTokens: (accessToken, refreshToken) => this.setTokens(accessToken, refreshToken),
        clearTokens: () => this.clearTokens(),
        onAuthFailure: () => this.handleAuthFailure(),
      },
      output,
    );
  }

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

  static getInstance(): AuthManager {
    if (!AuthManager.instance) {
      throw new Error('AuthManager not initialized. Call AuthManager.init() first.');
    }
    return AuthManager.instance;
  }

  /** Store a FastAPI JWT obtained by exchanging a vscode_id. */
  async setToken(token: string): Promise<void> {
    await this.setTokens(token, '');
    await this.context.globalState.update(
      AuthManager.USER_KEY,
      JSON.stringify({ id: 'vscode-user', email: '', username: 'VS Code User', role: 'student' }),
    );
    this.output.appendLine('[Auth] Token stored');
    this._onDidChangeAuthState.fire();
  }

  /** Log the user out by clearing stored tokens. */
  async logout(): Promise<void> {
    this.output.appendLine('[Auth] Logging out...');
    await this.clearTokens();
    this.output.appendLine('[Auth] Logout complete');
    vscode.window.showInformationMessage('Logged out of Craftd.');
    this._onDidChangeAuthState.fire();
  }

  async isAuthenticated(): Promise<boolean> {
    const token = this.context.globalState.get<string>(AuthManager.ACCESS_TOKEN_KEY);
    return !!token;
  }

  async getAccessToken(): Promise<string | null> {
    const token = this.context.globalState.get<string>(AuthManager.ACCESS_TOKEN_KEY);
    this.output.appendLine(`[Auth] getAccessToken: ${token ? 'found' : 'null'}`);
    return token ?? null;
  }

  async getRefreshToken(): Promise<string | null> {
    return this.context.globalState.get<string>(AuthManager.REFRESH_TOKEN_KEY) ?? null;
  }

  async getUser(): Promise<{ id: string; email: string; username?: string; role?: string } | null> {
    const userJson = this.context.globalState.get<string>(AuthManager.USER_KEY);
    if (!userJson) return null;
    try {
      return JSON.parse(userJson);
    } catch {
      return null;
    }
  }

  private async setTokens(accessToken: string, refreshToken: string): Promise<void> {
    await this.context.globalState.update(AuthManager.ACCESS_TOKEN_KEY, accessToken);
    await this.context.globalState.update(AuthManager.REFRESH_TOKEN_KEY, refreshToken);
    this.output.appendLine('[Auth] Tokens stored in globalState');
  }

  private async clearTokens(): Promise<void> {
    await this.context.globalState.update(AuthManager.ACCESS_TOKEN_KEY, undefined);
    await this.context.globalState.update(AuthManager.REFRESH_TOKEN_KEY, undefined);
    await this.context.globalState.update(AuthManager.USER_KEY, undefined);
    this.output.appendLine('[Auth] Tokens cleared from globalState');
  }

  private async handleAuthFailure(): Promise<void> {
    this.output.appendLine('[Auth] Authentication failure');
    await this.clearTokens();
    this._onDidChangeAuthState.fire();
    vscode.window.showWarningMessage(
      'Session expired. Please log in again via the Craftd extension.',
    );
  }

  dispose(): void {
    this._onDidChangeAuthState.dispose();
  }
}
