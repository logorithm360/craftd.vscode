import * as vscode from 'vscode';
import { getWorkspaceRoot } from './context';

export async function getHoverInfo(filePath: string, line: number, column: number): Promise<string> {
  const root = getWorkspaceRoot();
  if (!root) { return JSON.stringify({ error: 'No workspace open' }); }
  try {
    const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
    const pos = new vscode.Position(line, column);
    const hovers = await vscode.commands.executeCommand<vscode.Hover[]>(
      'vscode.executeHoverProvider', uri, pos,
    );
    if (!hovers || hovers.length === 0) { return JSON.stringify({ found: false }); }
    const result = hovers.map(h => ({
      contents: h.contents.map(c => {
        if (c instanceof vscode.MarkdownString) { return c.value; }
        if (typeof c === 'string') { return c; }
        if (c && typeof c === 'object' && 'value' in c) { return (c as any).value; }
        return String(c);
      }),
      range: h.range ? {
        startLine: h.range.start.line,
        startColumn: h.range.start.character,
        endLine: h.range.end.line,
        endColumn: h.range.end.character,
      } : null,
    }));
    return JSON.stringify({ found: true, hovers: result });
  } catch (error) {
    return JSON.stringify({ error: String(error) });
  }
}
