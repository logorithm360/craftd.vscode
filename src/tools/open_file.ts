import * as vscode from 'vscode';
import { getWorkspaceRoot } from './context';

export async function openFile(filePath: string, line?: number): Promise<string> {
  const root = getWorkspaceRoot();
  if (!root) { return JSON.stringify({ error: 'No workspace open' }); }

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
