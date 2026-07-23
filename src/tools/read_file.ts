import * as vscode from 'vscode';
import { getWorkspaceRoot } from './context';

export async function readFile(filePath: string, startLine?: number, endLine?: number): Promise<string> {
  const root = getWorkspaceRoot();
  if (!root) { return JSON.stringify({ error: 'No workspace open' }); }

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
