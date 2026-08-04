import * as vscode from 'vscode';
import { AuthManager } from '../auth/auth-manager';
import { CRAFTD_TUTOR_VIEW_TYPE, TutorWebSocketClient, OnboardWsClient } from '../wsClient';
import { getWebviewContent } from './html';
import { MockOnboardWsClient, MockTutorWebSocketClient } from './demo-mock';

export class ChatViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = CRAFTD_TUTOR_VIEW_TYPE;

  private _view?: vscode.WebviewView;
  private wsClient?: TutorWebSocketClient;
  private onboardClient?: OnboardWsClient;
  private authStateDisposable?: vscode.Disposable;
  private isDemoMode: boolean = false;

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
        this.output.appendLine(`[ChatView] Unhandled error in message handler: ${e}`);
      }
    });

    webviewView.onDidDispose(() => {
      this.authStateDisposable?.dispose();
      this.wsClient?.disconnect();
      this.wsClient = undefined;
      this.onboardClient?.disconnect();
      this.onboardClient = undefined;
    });

    if (this.authStateDisposable) {
      this.authStateDisposable.dispose();
    }
    this.authStateDisposable = this.authManager.onDidChangeAuthState(() => {
      this.sendAuthState();
    });
  }

  private async handleMessage(msg: Record<string, unknown>): Promise<void> {
    this.output.appendLine(`[ChatView] Received: ${msg.type}`);
    switch (msg.type) {
      case 'toggleDemoMode':
        this.isDemoMode = msg.enabled as boolean;
        this.output.appendLine(`[ChatView] Demo Mode state toggled: ${this.isDemoMode}`);
        // If logged in, reload state
        await this.sendAuthState();
        break;
      case 'getAuthState':
        await this.sendAuthState();
        break;
      case 'getProjects':
        await this.fetchAndSendProjects();
        break;
      case 'getTasks':
        await this.fetchAndSendTasks(msg.projectId as string);
        break;
      case 'sendMessage':
        await this.handleSendMessage(msg.content as string);
        break;
      case 'connectTutor':
        await this.connectTutor(msg.projectId as string, msg.taskId as string, msg.taskTitle as string);
        break;
      case 'disconnectTutor':
        await this.disconnectTutor();
        break;
      case 'connectVscode':
        await this.handleConnectVscode(msg.vscodeId as string);
        break;
      case 'logout':
        await this.handleLogout();
        break;
    }
  }

  private async fetchAndSendProjects(): Promise<void> {
    try {
      if (this.isDemoMode) {
        this.output.appendLine('[ChatView] Demo Mode: Fetching mock projects...');
        const projects = [
          {
            id: 'demo-project',
            title: 'Decorative React Cards',
            sections: [
              { title: 'Part 1: Setup & Environment' },
              { title: 'Part 2: Designing & Styling' },
              { title: 'Part 3: Advanced Debugging & Inline Explanations' }
            ]
          }
        ];
        this._view?.webview.postMessage({
          type: 'projects',
          projects,
        });
        return;
      }

      this.output.appendLine('[ChatView] Fetching projects...');
      const response = await this.authManager.teachingApiClient.get<{ projects: unknown[] }>('/teaching/projects');
      if (response.ok && response.data) {
        this.output.appendLine(`[ChatView] Fetched ${response.data.projects.length} projects`);
        this._view?.webview.postMessage({
          type: 'projects',
          projects: response.data.projects,
        });
      } else {
        this.output.appendLine(`[ChatView] Failed to fetch projects: ${response.error}`);
        this._view?.webview.postMessage({
          type: 'error',
          content: 'Failed to fetch projects: ' + (response.error || 'Unknown error'),
        });
      }
    } catch (e) {
      this.output.appendLine(`[ChatView] fetchAndSendProjects error: ${e}`);
      this._view?.webview.postMessage({
        type: 'error',
        content: 'Error fetching projects: ' + String(e),
      });
    }
  }

  private async fetchAndSendTasks(projectId: string): Promise<void> {
    try {
      if (this.isDemoMode && projectId === 'demo-project') {
        this.output.appendLine('[ChatView] Demo Mode: Fetching mock tasks...');
        const tasks = [
          { id: 'TASK-VITE', project_id: 'demo-project', title: '1. Setup React & Vite Development App' },
          { id: 'TASK-CARD', project_id: 'demo-project', title: '2. Create a Modern Decorative Profile Card' },
          { id: 'TASK-DEBUG', project_id: 'demo-project', title: '3. Real-Time Debugging & Diagnostic Analysis' },
          { id: 'TASK-EXPLAIN', project_id: 'demo-project', title: '4. Visual Inline Code Explanation Demo' },
          { id: 'TASK-CONVENTIONS', project_id: 'demo-project', title: '5. Strict Coding Conventions & Guard Rails Test' },
          { id: 'TASK-DOCS', project_id: 'demo-project', title: '6. MDN and Official Documentation Update Fetch' },
        ];
        this._view?.webview.postMessage({
          type: 'tasks',
          tasks,
        });
        return;
      }

      this.output.appendLine(`[ChatView] Fetching tasks for project ${projectId}...`);
      const response = await this.authManager.teachingApiClient.get<{ tasks: unknown[] }>(`/teaching/tasks?project_id=${projectId}`);
      if (response.ok && response.data) {
        this.output.appendLine(`[ChatView] Fetched ${response.data.tasks.length} tasks`);
        this._view?.webview.postMessage({
          type: 'tasks',
          tasks: response.data.tasks,
        });
      } else {
        this.output.appendLine(`[ChatView] Failed to fetch tasks: ${response.error}`);
        this._view?.webview.postMessage({
          type: 'error',
          content: 'Failed to fetch tasks: ' + (response.error || 'Unknown error'),
        });
      }
    } catch (e) {
      this.output.appendLine(`[ChatView] fetchAndSendTasks error: ${e}`);
      this._view?.webview.postMessage({
        type: 'error',
        content: 'Error fetching tasks: ' + String(e),
      });
    }
  }

  private async sendAuthState(): Promise<void> {
    try {
      const authenticated = this.isDemoMode ? true : await this.authManager.isAuthenticated();
      this.output.appendLine(`[ChatView] sendAuthState: authenticated=${authenticated}`);
      this._view?.webview.postMessage({ type: 'authState', authenticated });
    } catch (e) {
      this.output.appendLine(`[ChatView] sendAuthState error: ${e}`);
      this._view?.webview.postMessage({ type: 'authState', authenticated: false });
    }
  }

  private async handleSendMessage(content: string): Promise<void> {
    try {
      const token = this.isDemoMode ? 'mock-jwt-token-demo' : await this.authManager.getAccessToken();
      this.output.appendLine(`[ChatView] Sending message len=${content.length} tokenPresent=${Boolean(token)}`);
      if (!token) {
        this._view?.webview.postMessage({ type: 'error', content: 'Not authenticated. Connect via VS Code ID first.' });
        return;
      }

      // Route message to active tutor session if connected
      if (this.wsClient) {
        this.output.appendLine('[ChatView] Routing message to active Tutor WebSocket client');
        const mockClient = this.wsClient as any;
        if (typeof mockClient.sendMessage === 'function') {
          mockClient.sendMessage(content);
        }
        return;
      }

      if (!this.onboardClient) {
        await this.connectOnboard(token);
      }

      this.onboardClient?.sendMessage(content);
    } catch (e) {
      this.output.appendLine(`[ChatView] handleSendMessage error: ${e}`);
      this._view?.webview.postMessage({ type: 'error', content: 'Error: ' + String(e) });
    }
  }

  private async connectOnboard(token: string): Promise<void> {
    try {
      if (this.onboardClient) {
        this.onboardClient.disconnect();
        this.onboardClient = undefined;
      }

      this.output.appendLine('[ChatView] Starting onboard session');

      if (this.isDemoMode) {
        this.onboardClient = new MockOnboardWsClient(
          token,
          {
            onToken: (content) => {
              this._view?.webview.postMessage({ type: 'token', content });
            },
            onInfo: (content) => {
              this._view?.webview.postMessage({ type: 'info', content });
            },
            onError: (content) => {
              this._view?.webview.postMessage({ type: 'error', content });
            },
            onProjectCreated: (project) => {
              this._view?.webview.postMessage({ type: 'project_created', project });
            },
            onDone: () => {
              this._view?.webview.postMessage({ type: 'done' });
            },
            onDisconnect: () => {
              this.onboardClient = undefined;
            },
          },
          this.output,
        ) as any;

        const result = await (this.onboardClient as any).connect();
        if (!result.success) {
          this._view?.webview.postMessage({ type: 'error', content: 'Failed to connect: ' + (result.error || 'unknown') });
          this.onboardClient = undefined;
        }
        return;
      }

      this.onboardClient = new OnboardWsClient(
        token,
        {
          onToken: (content) => {
            this._view?.webview.postMessage({ type: 'token', content });
          },
          onInfo: (content) => {
            this._view?.webview.postMessage({ type: 'info', content });
          },
          onError: (content) => {
            this._view?.webview.postMessage({ type: 'error', content });
          },
          onProjectCreated: (project) => {
            this._view?.webview.postMessage({ type: 'project_created', project });
          },
          onDone: () => {
            this._view?.webview.postMessage({ type: 'done' });
          },
          onDisconnect: () => {
            this.onboardClient = undefined;
          },
        },
        this.output,
      );

      const result = await this.onboardClient.connect();
      if (!result.success) {
        this._view?.webview.postMessage({ type: 'error', content: 'Failed to connect: ' + (result.error || 'unknown') });
        this.onboardClient = undefined;
      }
    } catch (e) {
      this.output.appendLine(`[ChatView] connectOnboard error: ${e}`);
      this._view?.webview.postMessage({ type: 'error', content: 'Connection failed: ' + String(e) });
      this.onboardClient = undefined;
    }
  }

  private async connectTutor(projectId: string, taskId: string, taskTitle?: string): Promise<void> {
    try {
      if (this.wsClient) {
        this.wsClient.disconnect();
        this.wsClient = undefined;
      }

      const token = this.isDemoMode ? 'mock-jwt-token-demo' : await this.authManager.getAccessToken();
      if (!token) {
        this._view?.webview.postMessage({ type: 'connectResult', success: false, error: 'Not authenticated.' });
        return;
      }

      this._view?.webview.postMessage({ type: 'showChat', taskTitle: taskTitle || '' });

      this.output.appendLine(`[ChatView] Starting tutor session for task ${taskId}`);

      if (this.isDemoMode) {
        this.wsClient = new MockTutorWebSocketClient({
          token,
          taskId,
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
            this.output.appendLine(`[ChatView] Session error: ${message}`);
            this._view?.webview.postMessage({ type: 'error', message });
          },
          onDisconnect: () => {
            this._view?.webview.postMessage({ type: 'showWelcome' });
          },
        }) as any;

        const result = await (this.wsClient as any).connect();
        if (!result.success) {
          this._view?.webview.postMessage({ type: 'connectResult', success: false, error: result.error });
          this.output.appendLine(`[ChatView] WS connect failed: ${result.error}`);
        } else {
          this._view?.webview.postMessage({ type: 'connectResult', success: true });
        }
        return;
      }

      this.wsClient = new TutorWebSocketClient({
        token,
        taskId,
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
          this.output.appendLine(`[ChatView] Session error: ${message}`);
          this._view?.webview.postMessage({ type: 'error', message });
        },
        onDisconnect: () => {
          this._view?.webview.postMessage({ type: 'showWelcome' });
        },
      });

      const result = await this.wsClient.connect();
      if (!result.success) {
        this._view?.webview.postMessage({ type: 'connectResult', success: false, error: result.error });
        this.output.appendLine(`[ChatView] WS connect failed: ${result.error}`);
      } else {
        this._view?.webview.postMessage({ type: 'connectResult', success: true });
      }
    } catch (e) {
      this.output.appendLine(`[ChatView] connectTutor error: ${e}`);
      this._view?.webview.postMessage({ type: 'connectResult', success: false, error: String(e) });
    }
  }

  private async disconnectTutor(): Promise<void> {
    this.wsClient?.disconnect();
    this.wsClient = undefined;
    this._view?.webview.postMessage({ type: 'showWelcome' });
  }

  private async handleConnectVscode(vscodeId: string): Promise<void> {
    try {
      if (this.isDemoMode) {
        this.output.appendLine('[ChatView] Demo Mode: Mocking vscode_id JWT exchange');
        await this.authManager.setToken('mock-jwt-token-demo');
        this._view?.webview.postMessage({ type: 'authResult', success: true });
        return;
      }

      this.output.appendLine('[ChatView] Exchanging vscode_id for JWT...');
      const result = await this.authManager.teachingApiClient.exchangeVscodeId(vscodeId);
      await this.authManager.setToken(result.access_token);
      this._view?.webview.postMessage({ type: 'authResult', success: true });
    } catch (e) {
      this.output.appendLine(`[ChatView] VSCode ID exchange failed: ${e}`);
      this._view?.webview.postMessage({ type: 'authResult', success: false, message: String(e) });
    }
  }

  private async handleLogout(): Promise<void> {
    this.wsClient?.disconnect();
    this.wsClient = undefined;
    this.onboardClient?.disconnect();
    this.onboardClient = undefined;
    try {
      await this.authManager.logout();
    } catch (e) {
      this.output.appendLine(`[ChatView] Logout error: ${e}`);
    }
    this._view?.webview.postMessage({ type: 'authState', authenticated: false });
  }
}
