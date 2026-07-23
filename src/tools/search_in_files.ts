import * as vscode from 'vscode';
import { getWorkspaceRoot } from './context';

export async function searchInFiles(pattern: string, filePattern?: string): Promise<string> {
  const root = getWorkspaceRoot();
  if (!root) { return JSON.stringify({ error: 'No workspace open' }); }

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
