import * as vscode from 'vscode';
import { getWorkspaceRoot } from './context';

export async function replaceLines(filePath: string, startLine: number, endLine: number, newText: string): Promise<string> {
  const root = getWorkspaceRoot();
  if (!root) { return JSON.stringify({ error: 'No workspace open' }); }
  try {
    const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
    const raw = await vscode.workspace.fs.readFile(uri);
    const content = new TextDecoder('utf-8').decode(raw);
    const lines = content.split('\n');

    const startIdx = Math.max(1, startLine) - 1;
    const endIdx = Math.min(lines.length, endLine);

    const countToRemove = endIdx - startIdx;
    if (countToRemove < 0 || startIdx >= lines.length) {
      return JSON.stringify({ error: 'Invalid line range' });
    }

    const newLines = newText.split('\n');
    lines.splice(startIdx, countToRemove, ...newLines);

    const updated = lines.join('\n');
    await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(updated));

    return JSON.stringify({
      success: true,
      filePath,
      startLine,
      endLine,
      newLineCount: newLines.length,
    });
  } catch (error) {
    return JSON.stringify({ error: String(error) });
  }
}
