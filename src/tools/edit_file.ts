import * as vscode from 'vscode';
import { getWorkspaceRoot } from './context';

export async function editFile(filePath: string, oldString: string, newString: string): Promise<string> {
  const root = getWorkspaceRoot();
  if (!root) { return JSON.stringify({ error: 'No workspace open' }); }
  try {
    const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
    const raw = await vscode.workspace.fs.readFile(uri);
    const content = new TextDecoder('utf-8').decode(raw);
    if (!content.includes(oldString)) {
      return JSON.stringify({ error: 'oldString not found in file' });
    }
    const updated = content.replace(oldString, newString);
    await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(updated));
    return JSON.stringify({ success: true, filePath, replacedCount: 1 });
  } catch (error) {
    return JSON.stringify({ error: String(error) });
  }
}
