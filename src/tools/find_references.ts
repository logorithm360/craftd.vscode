import * as vscode from 'vscode';
import { getWorkspaceRoot } from './context';

export async function findReferences(filePath: string, line: number, column: number): Promise<string> {
  const root = getWorkspaceRoot();
  if (!root) { return JSON.stringify({ error: 'No workspace open' }); }
  try {
    const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
    const pos = new vscode.Position(line, column);
    const refs = await vscode.commands.executeCommand<vscode.Location[]>(
      'vscode.executeReferenceProvider', uri, pos,
    );
    if (!refs) { return JSON.stringify({ found: false, references: [] }); }
    const result = refs.map(r => ({
      filePath: vscode.workspace.asRelativePath(r.uri),
      line: r.range.start.line,
      column: r.range.start.character,
    }));
    const files = [...new Set(result.map(r => r.filePath))];
    return JSON.stringify({ found: true, references: result, count: result.length, summary: files.join(', ') });
  } catch (error) {
    return JSON.stringify({ error: String(error) });
  }
}
