import * as vscode from 'vscode';
import { AuthManager } from '../auth/auth-manager';
import { CRAFTD_TUTOR_VIEW_TYPE, TutorWebSocketClient } from '../wsClient';
import { getWebviewContent } from './html';

export class ChatViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = CRAFTD_TUTOR_VIEW_TYPE;

  private _view?: vscode.WebviewView;
  private wsClient?: TutorWebSocketClient;
  private authStateDisposable?: vscode.Disposable;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly authManager: AuthManager,
    private readonly output: vscode.OutputChannel,
  ) {}

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken,
  ): void {
    this._view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.extensionUri],
    };

    webviewView.webview.html = getWebviewContent(
      webviewView.webview.asWebviewUri(this.extensionUri).toString(),
    );

    webviewView.webview.onDidReceiveMessage(async (msg) => {
      try {
        await this.handleMessage(msg);
      } catch (e) {
        this.output.appendLine(`[ChatView] Unhandled error: ${e}`);
      }
    });

    webviewView.onDidDispose(() => {
      this.authStateDisposable?.dispose();
      this.wsClient?.disconnect();
      this.wsClient = undefined;
    });

    this.authStateDisposable = this.authManager.onDidChangeAuthState(() => {
      this.sendAuthState();
    });
  }

  private async handleMessage(msg: Record<string, unknown>): Promise<void> {
    this.output.appendLine(`[ChatView] Received: ${msg.type}`);
    switch (msg.type) {
      case 'getAuthState':
        await this.sendAuthState();
        break;
      case 'setDevToken':
        await this.handleSetDevToken(msg.token as string);
        break;
      case 'sendMessage':
        await this.handleSendMessage(msg.content as string);
        break;
    }
  }

  private async sendAuthState(): Promise<void> {
    try {
      const authenticated = await this.authManager.isAuthenticated();
      this.output.appendLine(`[ChatView] sendAuthState: ${authenticated}`);
      this._view?.webview.postMessage({ type: 'authState', authenticated });
    } catch (e) {
      this.output.appendLine(`[ChatView] sendAuthState error: ${e}`);
      this._view?.webview.postMessage({ type: 'authState', authenticated: false });
    }
  }

  private async handleSetDevToken(token: string): Promise<void> {
    this.output.appendLine(`[ChatView] handleSetDevToken: len=${token.length}`);
    try {
      await this.authManager.setDevToken(token);
      this.output.appendLine('[ChatView] Token saved');
      this._view?.webview.postMessage({ type: 'authResult', success: true, message: 'Token saved' });
    } catch (error) {
      this.output.appendLine(`[ChatView] Token error: ${error}`);
      this._view?.webview.postMessage({ type: 'authResult', success: false, message: String(error) });
    }
  }

  private async handleSendMessage(content: string): Promise<void> {
    try {
      const token = await this.authManager.getAccessToken();
      if (!token) {
        this._view?.webview.postMessage({ type: 'error', content: 'Not authenticated.' });
        return;
      }

      if (!this.wsClient) {
        await this.connectSession(token);
      }

      this.wsClient?.sendMessage(content);
    } catch (e) {
      this.output.appendLine(`[ChatView] send error: ${e}`);
      this._view?.webview.postMessage({ type: 'error', content: String(e) });
    }
  }

  private async connectSession(token: string): Promise<void> {
    this.output.appendLine('[ChatView] Connecting unified session');

    this.wsClient = new TutorWebSocketClient({
      token,
      output: this.output,
      onToken: (content) => {
        this._view?.webview.postMessage({ type: 'token', content });
      },
      onCodeExample: (language, code) => {
        this._view?.webview.postMessage({ type: 'code_example', language, code });
      },
      onToolCall: (name, args) => {
        this._view?.webview.postMessage({ type: 'tool_call', name, arguments: args });
      },
      onInfo: (content) => {
        this._view?.webview.postMessage({ type: 'info', content });
      },
      onDone: () => {
        this._view?.webview.postMessage({ type: 'done' });
      },
      onError: (message) => {
        this.output.appendLine(`[ChatView] Error: ${message}`);
        this._view?.webview.postMessage({ type: 'error', message });
      },
      onPhaseTransition: (phase) => {
        this._view?.webview.postMessage({ type: 'phase_transition', phase });
      },
      onProjectCreated: (project) => {
        this._view?.webview.postMessage({ type: 'project_created', project });
      },
      onDisconnect: () => {
        this.wsClient = undefined;
        this._view?.webview.postMessage({ type: 'info', content: 'Disconnected from tutor' });
      },
    });

    const result = await this.wsClient.connect();
    if (!result.success) {
      this._view?.webview.postMessage({ type: 'error', content: 'Connection failed: ' + (result.error || '') });
      this.wsClient = undefined;
    }
  }
}
