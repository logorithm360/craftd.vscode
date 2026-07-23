import * as vscode from 'vscode';
import { AuthManager } from '../auth/auth-manager';
import { EXTENSION_TOOLS } from '../tools';
import { getProjectWebviewContent } from './project-html';

export const PROJECT_VIEW_TYPE = 'craftd-extension.projectView';

export class ProjectPanelProvider implements vscode.WebviewViewProvider {
  private _view?: vscode.WebviewView;

  constructor(
    private readonly authManager: AuthManager,
    private readonly output: vscode.OutputChannel,
  ) {}

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken,
  ): void {
    this._view = webviewView;

    webviewView.webview.options = { enableScripts: true };
    webviewView.webview.html = getProjectWebviewContent();

    webviewView.webview.onDidReceiveMessage(async (msg) => {
      await this.handleMessage(msg);
    });
  }

  private async handleMessage(msg: Record<string, unknown>): Promise<void> {
    switch (msg.type) {
      case 'getAuthState':
        await this.sendAuthState();
        break;
      case 'getTools':
        this.sendTools();
        break;
      case 'setVscodeId':
        await this.handleSetVscodeId(msg.vscodeId as string);
        break;
      case 'reconnect':
        await this.handleReconnect();
        break;
      case 'disconnect':
        await this.authManager.logout();
        break;
      case 'openProject':
        await this.handleOpenProject(msg.projectId as string);
        break;
    }
  }

  private async sendAuthState(): Promise<void> {
    const authenticated = await this.authManager.isAuthenticated();
    const user = await this.authManager.getUser();
    this._view?.webview.postMessage({ type: 'authState', authenticated, user });
  }

  private async handleSetVscodeId(vscodeId: string): Promise<void> {
    this.output.appendLine('[ProjectPanel] Connecting VS Code ID...');
    const success = await this.authManager.storeVscodeId(vscodeId);
    this._view?.webview.postMessage({
      type: 'vscodeIdResult',
      success,
      error: success ? undefined : 'Invalid VS Code ID',
    });
    if (success) {
      void this.handleReconnect();
    }
  }

  private sendTools(): void {
    this._view?.webview.postMessage({
      type: 'tools',
      tools: EXTENSION_TOOLS.map((t) => ({
        name: t.function.name,
        description: t.function.description,
      })),
    });
  }

  private async handleReconnect(): Promise<void> {
    try {
      // Load projects from FastAPI
      const resp = await this.authManager.teachingApiClient.get<{
        projects: Array<{ id: string; title: string; section_count: number; status: string }>;
      }>('/teaching/projects');

      if (resp.ok && resp.data) {
        this._view?.webview.postMessage({
          type: 'projects',
          projects: resp.data.projects || [],
        });
      }
    } catch (error) {
      this.output.appendLine(`[ProjectPanel] Reconnect failed: ${error}`);
    }
  }

  private async handleOpenProject(projectId: string): Promise<void> {
    try {
      const resp = await this.authManager.teachingApiClient.get<{
        project: {
          id: string; title: string; description: string;
          sections: Array<{
            id: string; name: string; description: string;
            tasks: Array<{ id: string; instructions: string; status: string }>;
          }>;
        };
      }>(`/teaching/projects/${projectId}`);

      if (resp.ok && resp.data) {
        this._view?.webview.postMessage({
          type: 'projectDetail',
          project: resp.data.project || resp.data,
        });
      }
    } catch (error) {
      this.output.appendLine(`[ProjectPanel] Open project failed: ${error}`);
    }
  }

  /**
   * Called externally after auto-reconnect to push projects to the webview.
   */
  postProjects(projects: Array<{ id: string; title: string; section_count: number; status: string }>): void {
    this._view?.webview.postMessage({ type: 'projects', projects });
  }

  /**
   * Called externally to show "Loading your projects..." in the webview.
   */
  postLoadingProjects(): void {
    this._view?.webview.postMessage({ type: 'loadingProjects' });
  }

  /**
   * Called externally after auth state changes to sync the webview.
   */
  async postAuthState(): Promise<void> {
    await this.sendAuthState();
  }
}
