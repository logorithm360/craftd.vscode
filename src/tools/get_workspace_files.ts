import * as vscode from 'vscode';
import { getWorkspaceRoot } from './context';

export async function getWorkspaceFiles(subPath?: string): Promise<string> {
  const root = getWorkspaceRoot();
  if (!root) { return JSON.stringify({ error: 'No workspace open' }); }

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
