import * as vscode from 'vscode';
import { getWorkspaceRoot } from './context';

export async function writeFile(filePath: string, content: string): Promise<string> {
  const root = getWorkspaceRoot();
  if (!root) { return JSON.stringify({ error: 'No workspace open' }); }
  try {
    const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
    const bytes = new TextEncoder().encode(content);
    await vscode.workspace.fs.writeFile(uri, bytes);
    return JSON.stringify({ success: true, filePath, bytesWritten: bytes.length });
  } catch (error) {
    return JSON.stringify({ error: String(error) });
  }
}
