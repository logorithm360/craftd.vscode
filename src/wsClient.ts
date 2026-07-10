import * as vscode from 'vscode';
import { EXTENSION_TOOLS } from './toolSchemas';
import WebSocket from 'ws';

export const CRAFTD_TUTOR_VIEW_TYPE = 'craftd-extension.tutorView';

const WS_URL = 'ws://localhost:8000';

interface WsClientOptions {
  token: string;
  taskId: string;
  output: vscode.OutputChannel;
  onToken: (content: string) => void;
  onCodeExample: (language: string, code: string) => void;
  onToolCall: (name: string, args: unknown) => void;
  onInfo: (content: string) => void;
  onDone: () => void;
  onError: (message: string) => void;
  onDisconnect: () => void;
}

interface ConnectResult {
  success: boolean;
  error?: string;
}

export class TutorWebSocketClient {
  private ws: WebSocket | null = null;

  constructor(private opts: WsClientOptions) {}

  async connect(): Promise<ConnectResult> {
    const url = `${WS_URL}/ws/teaching/session?token=${encodeURIComponent(this.opts.token)}`;
    this.opts.output.appendLine(`[WSClient] Connecting to ${url}`);

    return new Promise((resolve) => {
      try {
        this.ws = new WebSocket(url);
      } catch (error) {
        this.opts.output.appendLine(`[WSClient] Failed to create WebSocket: ${error}`);
        resolve({ success: false, error: String(error) });
        return;
      }

      const connectionTimeout = setTimeout(() => {
        this.opts.output.appendLine('[WSClient] Connection timeout');
        this.disconnect();
        resolve({ success: false, error: 'Connection timeout' });
      }, 15000);

      this.ws.onopen = () => {
        clearTimeout(connectionTimeout);
        this.opts.output.appendLine('[WSClient] Connected');

        const msg = {
          type: 'register_tools',
          tools: EXTENSION_TOOLS,
          task_id: this.opts.taskId,
          student_skill_level: 'none',
        };

        this.ws!.send(JSON.stringify(msg));
        this.opts.output.appendLine('[WSClient] Sent register_tools');
        resolve({ success: true });
      };

      this.ws.onmessage = (event) => {
        this.handleMessage(event.data.toString());
      };

      this.ws.onerror = (event) => {
        clearTimeout(connectionTimeout);
        const errMsg = 'WebSocket error';
        this.opts.output.appendLine(`[WSClient] ${errMsg}`);
        resolve({ success: false, error: errMsg });
      };

      this.ws.onclose = (event) => {
        clearTimeout(connectionTimeout);
        this.opts.output.appendLine(`[WSClient] Closed (code=${event.code})`);
        this.opts.onDisconnect();
      };
    });
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
      this.opts.output.appendLine('[WSClient] Disconnected');
    }
  }

  private handleMessage(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw);
    } catch {
      this.opts.output.appendLine(`[WSClient] Failed to parse message: ${raw}`);
      return;
    }

    switch (msg.type) {
      case 'token':
        this.opts.onToken(msg.content as string);
        break;

      case 'code_example':
        this.opts.onCodeExample(msg.language as string || 'code', msg.code as string || '');
        break;

      case 'tool_call': {
        const name = msg.name as string;
        const args = msg.arguments as Record<string, unknown>;
        const toolCallId = msg.tool_call_id as string;
        this.opts.onToolCall(name, args);
        void this.executeTool(toolCallId, name, args || {});
        break;
      }

      case 'info':
        this.opts.onInfo(msg.content as string);
        break;

      case 'done':
        this.opts.onDone();
        break;

      case 'error':
        this.opts.onError(msg.message as string || 'Unknown error');
        break;

      default:
        this.opts.output.appendLine(`[WSClient] Unknown message type: ${msg.type}`);
    }
  }

  private async executeTool(
    toolCallId: string,
    name: string,
    args: Record<string, unknown>,
  ): Promise<void> {
    let result: string;
    try {
      result = await this.runExtensionTool(name, args);
    } catch (error) {
      result = JSON.stringify({ error: String(error) });
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        type: 'tool_result',
        tool_call_id: toolCallId,
        result,
      }));
      this.opts.output.appendLine(`[WSClient] Sent tool_result for ${name}`);
    }
  }

  private async runExtensionTool(name: string, args: Record<string, unknown>): Promise<string> {
    switch (name) {
      case 'get_workspace_files':
        return this.getWorkspaceFiles(args.path as string | undefined);
      case 'read_file':
        return this.readFile(
          args.filePath as string,
          args.startLine as number | undefined,
          args.endLine as number | undefined,
        );
      case 'get_active_editor':
        return this.getActiveEditor();
      case 'get_diagnostics':
        return this.getDiagnostics(args.filePath as string | undefined);
      case 'search_in_files':
        return this.searchInFiles(
          args.pattern as string,
          args.filePattern as string | undefined,
        );
      case 'insert_text':
        return this.insertText(args.text as string);
      case 'show_message':
        return this.showMessage(
          args.message as string,
          args.level as string | undefined,
        );
      case 'open_file':
        return this.openFile(
          args.filePath as string,
          args.line as number | undefined,
        );
      case 'run_command':
        return this.runCommand(args.command as string);
      case 'explain_code_inline':
        return this.explainCodeInline(
          args.filePath as string,
          args.startLine as number | undefined,
          args.endLine as number | undefined,
          args.explanation as string,
        );
      case 'generate_code_inline':
        return this.generateCodeInline(args.code as string);
      default:
        return JSON.stringify({ error: `Unknown tool: ${name}` });
    }
  }

  private getWorkspaceRoot(): string | undefined {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders || folders.length === 0) {return undefined;}
    return folders[0].uri.fsPath;
  }

  private async getWorkspaceFiles(subPath?: string): Promise<string> {
    const root = this.getWorkspaceRoot();
    if (!root) {return JSON.stringify({ error: 'No workspace open' });}

    const pattern = subPath ? `${subPath}/**` : '**';
    const files = await vscode.workspace.findFiles(
      new vscode.RelativePattern(root, pattern),
      '**/node_modules/**',
      100,
    );
    const paths = files
      .map((f) => f.fsPath.replace(root, '').replace(/^[\\/]/, ''))
      .sort();
    return JSON.stringify({ files: paths, count: paths.length, truncated: files.length === 100 });
  }

  private async readFile(filePath: string, startLine?: number, endLine?: number): Promise<string> {
    const root = this.getWorkspaceRoot();
    if (!root) {return JSON.stringify({ error: 'No workspace open' });}

    try {
      const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
      const raw = await vscode.workspace.fs.readFile(uri);
      const content = new TextDecoder('utf-8').decode(raw);
      const lines = content.split('\n');

      const start = Math.max(1, startLine || 1) - 1;
      const end = Math.min(lines.length, endLine || lines.length);
      const sliced = lines.slice(start, end).join('\n');

      return JSON.stringify({
        content: sliced,
        path: filePath,
        totalLines: lines.length,
        startLine: start + 1,
        endLine: end,
      });
    } catch (error) {
      return JSON.stringify({ error: `Cannot read ${filePath}: ${error}` });
    }
  }

  private getActiveEditor(): string {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {return JSON.stringify({ error: 'No active editor' });}

    const doc = editor.document;

    return JSON.stringify({
      filePath: vscode.workspace.asRelativePath(doc.uri),
      language: doc.languageId,
      lineCount: doc.lineCount,
      cursorLine: editor.selection.active.line + 1,
      cursorColumn: editor.selection.active.character + 1,
      hasSelection: !editor.selection.isEmpty,
      selectedText: editor.selection.isEmpty ? null : doc.getText(editor.selection),
      content: doc.getText(),
    });
  }

  private getDiagnostics(filePath?: string): string {
    const root = this.getWorkspaceRoot() || '';

    const mapDiag = (d: vscode.Diagnostic) => ({
      line: d.range.start.line + 1,
      column: d.range.start.character + 1,
      severity: this.severityLabel(d.severity),
      message: d.message,
      source: d.source,
      code: d.code,
    });

    if (filePath) {
      const uri = vscode.Uri.file(filePath);
      const items = vscode.languages.getDiagnostics(uri).map(mapDiag);
      return JSON.stringify({ filePath, diagnostics: items, count: items.length });
    }

    const allDiags = vscode.languages.getDiagnostics();
    const all: Record<string, unknown[]> = {};
    for (const [uri, items] of allDiags) {
      const relPath = uri.fsPath.replace(root, '').replace(/^[\\/]/, '');
      if (items.length > 0) {
        all[relPath] = items.map(mapDiag);
      }
    }
    return JSON.stringify({ diagnostics: all });
  }

  private severityLabel(s: vscode.DiagnosticSeverity): string {
    switch (s) {
      case vscode.DiagnosticSeverity.Error: return 'error';
      case vscode.DiagnosticSeverity.Warning: return 'warning';
      case vscode.DiagnosticSeverity.Information: return 'info';
      case vscode.DiagnosticSeverity.Hint: return 'hint';
      default: return 'unknown';
    }
  }

  private async searchInFiles(pattern: string, filePattern?: string): Promise<string> {
    const root = this.getWorkspaceRoot();
    if (!root) {return JSON.stringify({ error: 'No workspace open' });}

    const include = filePattern ? `**/${filePattern}` : '**/*.{ts,tsx,js,jsx,css,html,json,md}';
    const results: Array<{ file: string; line: number; text: string }> = [];

    try {
      const files = await vscode.workspace.findFiles(
        new vscode.RelativePattern(root, include),
        '**/node_modules/**',
        200,
      );

      for (const fileUri of files) {
        try {
          const raw = await vscode.workspace.fs.readFile(fileUri);
          const content = new TextDecoder('utf-8').decode(raw);
          const lines = content.split('\n');
          const relPath = fileUri.fsPath.replace(root, '').replace(/^[\\/]/, '');

          for (let i = 0; i < lines.length; i++) {
            if (lines[i].includes(pattern)) {
              results.push({ file: relPath, line: i + 1, text: lines[i].trim().substring(0, 200) });
            }
          }
        } catch {
          // skip unreadable files
        }
      }
    } catch {
      // findFiles failed
    }

    return JSON.stringify({
      pattern,
      matches: results.slice(0, 50),
      count: results.length,
      truncated: results.length > 50,
    });
  }

  private async insertText(text: string): Promise<string> {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {return JSON.stringify({ error: 'No active editor' });}

    const success = await editor.edit((editBuilder) => {
      editBuilder.insert(editor.selection.active, text);
    });

    return JSON.stringify({ inserted: success });
  }

  private async showMessage(message: string, level?: string): Promise<string> {
    const l = level || 'info';
    if (l === 'error') {
      await vscode.window.showErrorMessage(message);
    } else if (l === 'warning') {
      await vscode.window.showWarningMessage(message);
    } else {
      await vscode.window.showInformationMessage(message);
    }
    return JSON.stringify({ shown: true });
  }

  private async openFile(filePath: string, line?: number): Promise<string> {
    const root = this.getWorkspaceRoot();
    if (!root) {return JSON.stringify({ error: 'No workspace open' });}

    try {
      const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
      const doc = await vscode.workspace.openTextDocument(uri);
      const editor = await vscode.window.showTextDocument(doc);

      if (line && line > 0) {
        const pos = new vscode.Position(line - 1, 0);
        editor.selection = new vscode.Selection(pos, pos);
        editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
      }

      return JSON.stringify({ opened: filePath, line: line || null });
    } catch (error) {
      return JSON.stringify({ error: `Cannot open ${filePath}: ${error}` });
    }
  }

  private async runCommand(command: string): Promise<string> {
    const forbidden = ['rm -rf', 'sudo', 'shutdown', 'docker rm', 'git push --force'];
    if (forbidden.some((f) => command.toLowerCase().includes(f))) {
      return JSON.stringify({ error: 'Command blocked for safety' });
    }

    try {
      const shell = new vscode.ShellExecution(command, { cwd: this.getWorkspaceRoot() });
      const task = new vscode.Task(
        { type: 'shell' },
        vscode.TaskScope.Workspace,
        'Craftd Tutor',
        'Craftd',
        shell,
      );
      await vscode.tasks.executeTask(task);
      return JSON.stringify({ executed: true });
    } catch (error) {
      return JSON.stringify({ error: String(error) });
    }
  }

  private async explainCodeInline(
    filePath: string,
    startLine?: number,
    endLine?: number,
    explanation?: string,
  ): Promise<string> {
    const root = this.getWorkspaceRoot();
    if (!root) {return JSON.stringify({ error: 'No workspace open' });}
    if (!startLine || !endLine || !explanation) {
      return JSON.stringify({ error: 'Missing required params: filePath, startLine, endLine, explanation' });
    }

    try {
      const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
      const doc = await vscode.workspace.openTextDocument(uri);
      const editor = await vscode.window.showTextDocument(doc);

      const commentOpen = this.getCommentPrefix(doc.languageId);
      const lines = explanation.split('\n').map((l) => `${commentOpen} ${l}`).join('\n') + '\n';

      const insertPos = new vscode.Position(startLine - 1, 0);
      const success = await editor.edit((editBuilder) => {
        editBuilder.insert(insertPos, lines);
      });

      return JSON.stringify({ explained: success, filePath, atLine: startLine });
    } catch (error) {
      return JSON.stringify({ error: String(error) });
    }
  }

  private async generateCodeInline(code: string): Promise<string> {
    return JSON.stringify({ code, note: 'Inline generation not fully implemented — will show in chat instead' });
  }

  private getCommentPrefix(languageId: string): string {
    switch (languageId) {
      case 'javascript': case 'javascriptreact': case 'typescript': case 'typescriptreact':
      case 'css': case 'scss':
        return '//';
      case 'python':
        return '#';
      case 'html':
        return '<!--';
      default:
        return '//';
    }
  }
}

// ─── Onboard WS client (project creation conversation) ──────────────────────

interface OnboardCallbacks {
  onToken: (content: string) => void;
  onInfo: (content: string) => void;
  onError: (content: string) => void;
  onProjectCreated: (project: Record<string, unknown>) => void;
  onDone: () => void;
  onDisconnect: () => void;
}

export class OnboardWsClient {
  private ws: WebSocket | null = null;
  private url: string;

  constructor(
    token: string,
    private callbacks: OnboardCallbacks,
    private output: vscode.OutputChannel,
  ) {
    this.url = `${WS_URL}/ws/teaching/onboard?token=${encodeURIComponent(token)}`;
  }

  connect(): Promise<{ success: boolean; error?: string }> {
    return new Promise((resolve) => {
      try {
        this.ws = new WebSocket(this.url);
      } catch (error) {
        this.output.appendLine(`[OnboardWS] Failed: ${error}`);
        resolve({ success: false, error: String(error) });
        return;
      }

      const timeout = setTimeout(() => {
        this.disconnect();
        resolve({ success: false, error: 'Connection timeout' });
      }, 15000);

      this.ws.onopen = () => {
        clearTimeout(timeout);
        this.output.appendLine('[OnboardWS] Connected');
        resolve({ success: true });
      };

      this.ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(event.data.toString());
        } catch {
          return;
        }
        switch (msg.type) {
          case 'token':
            this.callbacks.onToken(msg.content as string);
            break;
          case 'info':
            this.callbacks.onInfo(msg.content as string);
            break;
          case 'error':
            this.callbacks.onError(msg.content as string);
            break;
          case 'project_created':
            this.callbacks.onProjectCreated(msg.project as Record<string, unknown>);
            break;
          case 'done':
            this.callbacks.onDone();
            break;
          default:
            this.output.appendLine(`[OnboardWS] Unknown type: ${msg.type}`);
        }
      };

      this.ws.onerror = () => {
        clearTimeout(timeout);
        resolve({ success: false, error: 'WebSocket error' });
      };

      this.ws.onclose = () => {
        this.callbacks.onDisconnect();
      };
    });
  }

  sendMessage(content: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'message', content }));
      this.output.appendLine(`[OnboardWS] Sent message: ${content.substring(0, 50)}...`);
    }
  }

  disconnect(): void {
    if (this.ws) {
      try {
        this.ws.send(JSON.stringify({ type: 'disconnect' }));
      } catch {
        // ignore
      }
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
      this.output.appendLine('[OnboardWS] Disconnected');
    }
  }
}
