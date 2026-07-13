import * as vscode from 'vscode';
import { TextDecoder } from 'node:util';
import { AuthManager } from './auth/auth-manager';
import { ChatViewProvider } from './webview/provider';
import { EXTENSION_TOOLS } from './tools';

/**
 * Extension configuration constants.
 * These should match the backend's .env configuration.
 */
const AUTH_CONFIG = {
  webAppUrl: 'http://localhost:3001',
  apiBaseUrl: 'http://localhost:3001',
  teachingApiBaseUrl: 'http://localhost:8000',
  uriScheme: 'vscode',
  publisher: 'craftd',
  extensionName: 'craftd-extension',
} as const;

/**
 * Activate the Craftd VS Code extension.
 *
 * This is called by VS Code when the extension is activated. We register:
 * - The authentication manager (PKCE flow, token storage, API client)
 * - The URI handler for the OAuth callback deep link
 * - Commands for login, logout, and the legacy hello world
 * - The tree data provider for the Craftd view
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

  // Register the URI handler for the OAuth callback deep link.
  // When the user logs in via the browser, the web app redirects to:
  //   vscode://craftd.craftd-extension/auth?code=xxx&state=yyy
  // VS Code routes this URI to the handler below.
  const uriHandler = vscode.window.registerUriHandler({
    handleUri(uri: vscode.Uri): void {
      output.appendLine(`[URI Handler] Received: ${uri.toString()}`);

      // Parse the path to determine the route
      const path = uri.path;

      if (path === '/auth' || path === '/auth/') {
        // Handle the authorization code callback
        authManager.handleCallback(uri);
      } else {
        output.appendLine(`[URI Handler] Unknown route: ${path}`);
      }
    },
  });
  context.subscriptions.push(uriHandler);
  output.appendLine('[URI Handler] Registered.');

  // Register the login command
  const loginCommand = vscode.commands.registerCommand(
    'craftd-extension.login',
    async () => {
      const isAuthenticated = await authManager.isAuthenticated();
      if (isAuthenticated) {
        const user = await authManager.getUser();
        vscode.window.showInformationMessage(
          `Already logged in as ${user?.username ?? user?.email ?? 'Unknown'}. Use "Craftd: Logout" to sign out.`,
        );
        return;
      }
      await authManager.login();
    },
  );
  context.subscriptions.push(loginCommand);

  // Register the logout command
  const logoutCommand = vscode.commands.registerCommand(
    'craftd-extension.logout',
    async () => {
      await authManager.logout();
    },
  );
  context.subscriptions.push(logoutCommand);

  // Register the legacy hello world command
  const helloCommand = vscode.commands.registerCommand(
    'craftd-extension.helloWorld',
    async () => {
      const frontendWorkspace = await detectFrontendProjects(output);
      if (!frontendWorkspace) {
        vscode.window.showWarningMessage(
          'Craftd Extension works only in frontend workspaces.',
        );
        return;
      }

      vscode.window.showInformationMessage('Hello World from craftd-extension!');
    },
  );
  context.subscriptions.push(helloCommand);

  // Register the tree view provider for the Craftd view.
  // The provider is auth-aware and shows different items depending on
  // whether the user is logged in or not.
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

  // Register the "Set Dev Token" command (for testing without NestJS OAuth)
  const setDevTokenCommand = vscode.commands.registerCommand(
    'craftd-extension.setDevToken',
    async () => {
      const token = await vscode.window.showInputBox({
        prompt: 'Paste the JWT from POST /teaching/dev-token',
        placeHolder: 'eyJhbGciOi...',
        password: true,
      });
      if (token) {
        await authManager.setDevToken(token.trim());
      }
    },
  );
  context.subscriptions.push(setDevTokenCommand);

  // Register a diagnostic command to test token storage
  const testTokenCommand = vscode.commands.registerCommand(
    'craftd-extension.testToken',
    async () => {
      output.show(true);
      output.appendLine('[TestToken] Running diagnostic...');
      const hasToken = await authManager.isAuthenticated();
      output.appendLine(`[TestToken] isAuthenticated: ${hasToken}`);

      if (!hasToken) {
        output.appendLine('[TestToken] No token found. Opening prompt...');
        const token = await vscode.window.showInputBox({
          prompt: 'Paste the JWT from POST /teaching/dev-token',
          placeHolder: 'eyJhbGciOi...',
          password: true,
        });
        if (token) {
          output.appendLine(`[TestToken] Storing token (length=${token.length})...`);
          await authManager.setDevToken(token.trim());
          output.appendLine('[TestToken] Token stored.');
        }
      }

      const stored = await authManager.getAccessToken();
      output.appendLine(`[TestToken] getAccessToken: ${stored ? 'found (len=' + stored.length + ')' : 'NULL'}`);
      if (stored) {
        vscode.window.showInformationMessage(`✅ Token stored (${stored.substring(0, 20)}...)`);
      } else {
        vscode.window.showErrorMessage('❌ Token still not found in storage');
      }
    },
  );
  context.subscriptions.push(testTokenCommand);

  // Refresh the tree view when auth state changes (login/logout)
  context.subscriptions.push(
    authManager.onDidChangeAuthState(() => {
      projectViewProvider.refresh();
    }),
  );

  const hasStoredToken = await authManager.isAuthenticated();
  if (!hasStoredToken) {
    const choice = await vscode.window.showWarningMessage(
      'Craftd needs a dev token before the tutor can connect. Enter one now?',
      'Set Dev Token',
      'Later',
    );
    if (choice === 'Set Dev Token') {
      await vscode.commands.executeCommand('craftd-extension.setDevToken');
    }
  }

  output.appendLine('Activation complete.');
  } catch (e) {
    vscode.window.showErrorMessage(`Craftd activation failed: ${e}`);
    console.error('[Craftd] Activation error:', e);
  }
}

/**
 * Detect whether the current workspace contains frontend projects.
 * Checks package.json dependencies, config files, and source file patterns.
 */
async function detectFrontendProjects(
  output: vscode.OutputChannel,
): Promise<boolean> {
  const workspaceFolders = vscode.workspace.workspaceFolders;
  if (!workspaceFolders) {
    output.appendLine('No workspace folders are open.');
    return false;
  }

  const FRONTEND_SIGNALS = [
    'react',
    'react-dom',
    'vue',
    '@vue/core',
    'svelte',
    '@angular/core',
    'next',
    'nuxt',
    'remix',
    '@remix-run/react',
    'vite',
    'astro',
    'solid-js',
  ];

  const CONFIG_FILES = [
    'vite.config.ts',
    'vite.config.js',
    'next.config.js',
    'next.config.ts',
    'next.config.mjs',
    'nuxt.config.ts',
    'nuxt.config.js',
    'svelte.config.js',
    'angular.json',
    'remix.config.js',
    'astro.config.mjs',
  ];

  for (const folder of workspaceFolders) {
    const root = folder.uri;

    // Check package.json for frontend framework dependencies
    try {
      const pkgUri = vscode.Uri.joinPath(root, 'package.json');
      const raw = await vscode.workspace.fs.readFile(pkgUri);
      const pkg = JSON.parse(new TextDecoder('utf-8').decode(raw)) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };

      const allDeps = {
        ...(pkg.dependencies ?? {}),
        ...(pkg.devDependencies ?? {}),
      };

      if (FRONTEND_SIGNALS.some((dep) => dep in allDeps)) {
        output.appendLine(`Frontend dependencies found in ${folder.name}.`);
        return true;
      }
    } catch (error) {
      output.appendLine(
        `Skipping package.json dependency check in ${folder.name}: ${String(error)}`,
      );
    }

    // Check for frontend config files
    for (const file of CONFIG_FILES) {
      try {
        await vscode.workspace.fs.stat(vscode.Uri.joinPath(root, file));
        output.appendLine(
          `Frontend config file "${file}" found in ${folder.name}.`,
        );
        return true;
      } catch {
        // File not found, keep checking
      }
    }

    // Check for frontend source file extensions
    const uiSourceFiles = await vscode.workspace.findFiles(
      new vscode.RelativePattern(folder, 'src/**/*.{jsx,tsx,vue}'),
      '**/node_modules/**',
      1,
    );

    if (uiSourceFiles.length > 0) {
      output.appendLine(`Frontend source files found in ${folder.name}.`);
      return true;
    }
  }

  return false;
}

/**
 * Called when the extension is deactivated.
 * Cleanup is handled automatically via `context.subscriptions`.
 */
export function deactivate() {}

/**
 * Tree data provider for the Craftd sidebar view.
 * Shows different items based on authentication state.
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

  /**
   * Trigger a tree view refresh.
   * Called when auth state changes (login/logout).
   */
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
      if (element.isToolsParent) {
        return EXTENSION_TOOLS.map((t, i) =>
          new CraftdTreeItem(
            t.function.name,
            t.function.description,
            `craftd-extension._toolDesc${i}`,
            vscode.TreeItemCollapsibleState.None,
            'gear',
          ),
        );
      }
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
          'Tools',
          `${EXTENSION_TOOLS.length} workspace tools available`,
          undefined,
          vscode.TreeItemCollapsibleState.Collapsed,
          'tools',
          true,
        ),
      );
      items.push(
        new CraftdTreeItem(
          'Scan Workspace',
          'Run Craftd project scan',
          'craftd-extension.helloWorld',
          vscode.TreeItemCollapsibleState.None,
          'debug-start',
        ),
      );
      items.push(
        new CraftdTreeItem(
          'Set Dev Token',
          'Paste a JWT token for the tutor',
          'craftd-extension.setDevToken',
          vscode.TreeItemCollapsibleState.None,
          'key',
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
          'Login to Craftd',
          'Sign in to your Craftd account',
          'craftd-extension.login',
          vscode.TreeItemCollapsibleState.None,
          'sign-in',
        ),
      );
      items.push(
        new CraftdTreeItem(
          'Set Dev Token',
          'Paste a JWT token for the tutor',
          'craftd-extension.setDevToken',
          vscode.TreeItemCollapsibleState.None,
          'key',
        ),
      );
    }

    return items;
  }
}

/**
 * A tree item in the Craftd sidebar view.
 * Each item has a label, optional tooltip, optional command, and icon.
 */
class CraftdTreeItem extends vscode.TreeItem {
  isToolsParent = false;

  constructor(
    label: string,
    tooltip: string,
    commandId: string | undefined,
    collapsibleState: vscode.TreeItemCollapsibleState,
    iconId?: string,
    isToolsParent = false,
  ) {
    super(label, collapsibleState);
    this.tooltip = tooltip;
    this.isToolsParent = isToolsParent;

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
