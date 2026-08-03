import * as vscode from 'vscode';
import { AuthManager } from './auth/auth-manager';
import { ChatViewProvider } from './webview/provider';

/**
 * Extension configuration constants.
 */
const AUTH_CONFIG = {
  teachingApiBaseUrl: 'http://localhost:8000',
} as const;

/**
 * Activate the Craftd VS Code extension.
 */
export async function activate(context: vscode.ExtensionContext) {
  try {
  const output = vscode.window.createOutputChannel('Craftd Extension');
  context.subscriptions.push(output);
  output.show(true);
  output.appendLine('[Craftd] Activation started.');
  output.appendLine(`[Craftd] Extension mode: ${context.extensionMode}`);

  // Initialize the AuthManager singleton
  const authManager = AuthManager.init(context, AUTH_CONFIG, output);
  context.subscriptions.push(authManager);

  // Register the logout command
  const logoutCommand = vscode.commands.registerCommand(
    'craftd-extension.logout',
    async () => {
      await authManager.logout();
    },
  );
  context.subscriptions.push(logoutCommand);

  // Register the tree view provider for the Craftd view.
  const projectViewProvider = new CraftdProjectViewProvider(authManager);
  context.subscriptions.push(
    vscode.window.registerTreeDataProvider(
      'craftd-extension.projectView',
      projectViewProvider,
    ),
  );

  // Register the Tutor webview view provider
  const tutorViewProvider = new ChatViewProvider(context.extensionUri, authManager, output);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      ChatViewProvider.viewType,
      tutorViewProvider,
      {
        webviewOptions: {
          retainContextWhenHidden: true,
        },
      },
    ),
  );

  // Register the "Start Tutor" command
  const startTutorCommand = vscode.commands.registerCommand(
    'craftd-extension.startTutor',
    async () => {
      const isAuthenticated = await authManager.isAuthenticated();
      if (!isAuthenticated) {
        vscode.window.showWarningMessage('Please log in first to use the Craftd Tutor.');
        return;
      }
      await vscode.commands.executeCommand('craftd-extension.tutorView.focus');
    },
  );
  context.subscriptions.push(startTutorCommand);

  // Register the "Open Tutor" command
  const openTutorCommand = vscode.commands.registerCommand(
    'craftd-extension.openTutor',
    async () => {
      const isAuthenticated = await authManager.isAuthenticated();
      if (!isAuthenticated) {
        vscode.window.showWarningMessage('Please log in first to use the Craftd Tutor.');
        return;
      }
      await vscode.commands.executeCommand('craftd-extension.tutorView.focus');
    },
  );
  context.subscriptions.push(openTutorCommand);

  // Refresh the tree view when auth state changes (login/logout)
  context.subscriptions.push(
    authManager.onDidChangeAuthState(() => {
      projectViewProvider.refresh();
    }),
  );

  output.appendLine('Activation complete.');
  } catch (e) {
    vscode.window.showErrorMessage(`Craftd activation failed: ${e}`);
    console.error('[Craftd] Activation error:', e);
  }
}

/**
 * Called when the extension is deactivated.
 */
export function deactivate() {}

/**
 * Tree data provider for the Craftd sidebar view.
 */
class CraftdProjectViewProvider
  implements vscode.TreeDataProvider<CraftdTreeItem>
{
  private _onDidChangeTreeData = new vscode.EventEmitter<
    CraftdTreeItem | undefined | void
  >();
  readonly onDidChangeTreeData: vscode.Event<
    CraftdTreeItem | undefined | void
  > = this._onDidChangeTreeData.event;

  constructor(private readonly authManager: AuthManager) {}

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: CraftdTreeItem): vscode.TreeItem {
    return element;
  }

  async getChildren(
    element?: CraftdTreeItem,
  ): Promise<CraftdTreeItem[]> {
    if (element) {
      return [];
    }

    const isAuthenticated = await this.authManager.isAuthenticated();
    const items: CraftdTreeItem[] = [];

    if (isAuthenticated) {
      const user = await this.authManager.getUser();
      const displayName = user?.username ?? user?.email ?? 'Connected';
      items.push(
        new CraftdTreeItem(
          `Logged in as ${displayName}`,
          `User ID: ${user?.id ?? 'N/A'}`,
          undefined,
          vscode.TreeItemCollapsibleState.None,
        ),
      );
      items.push(
        new CraftdTreeItem(
          'Logout',
          'Sign out of Craftd',
          'craftd-extension.logout',
          vscode.TreeItemCollapsibleState.None,
          'sign-out',
        ),
      );
    } else {
      items.push(
        new CraftdTreeItem(
          'Not connected',
          'Paste a VS Code ID in the Tutor panel to connect',
          undefined,
          vscode.TreeItemCollapsibleState.None,
        ),
      );
    }

    return items;
  }
}

/**
 * A tree item in the Craftd sidebar view.
 */
class CraftdTreeItem extends vscode.TreeItem {
  constructor(
    label: string,
    tooltip: string,
    commandId: string | undefined,
    collapsibleState: vscode.TreeItemCollapsibleState,
    iconId?: string,
  ) {
    super(label, collapsibleState);
    this.tooltip = tooltip;

    if (commandId) {
      this.command = {
        command: commandId,
        title: label,
      };
    }

    if (iconId) {
      this.iconPath = new vscode.ThemeIcon(iconId);
    }
  }
}
