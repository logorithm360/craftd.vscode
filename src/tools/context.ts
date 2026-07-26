import * as vscode from 'vscode';

export function getWorkspaceRoot(): string | undefined {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) { return undefined; }
  return folders[0].uri.fsPath;
}

export const explanationDecorationType = vscode.window.createTextEditorDecorationType({
  backgroundColor: 'rgba(74, 144, 226, 0.15)',
  isWholeLine: true,
  overviewRulerColor: 'rgba(74, 144, 226, 0.8)',
  overviewRulerLane: vscode.OverviewRulerLane.Right,
  after: {
    contentText: ' 💡 Tutor Explanation (Hover to read)',
    color: 'rgba(255, 255, 255, 0.9)',
    backgroundColor: 'rgba(74, 144, 226, 0.8)',
    margin: '0 0 0 1em',
    border: '1px solid rgba(74, 144, 226, 0.9)',
    fontStyle: 'italic',
    fontWeight: 'normal',
  }
});
