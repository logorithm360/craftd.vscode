import * as vscode from 'vscode';

export async function getActiveEditor(): Promise<string> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) { return JSON.stringify({ error: 'No active editor' }); }

  const doc = editor.document;

  return JSON.stringify({
    filePath: vscode.workspace.asRelativePath(doc.uri),
    language: doc.languageId,
    lineCount: doc.lineCount,
    cursorLine: editor.selection.active.line + 1,
    cursorColumn: editor.selection.active.character + 1,
    hasSelection: !editor.selection.isEmpty,
    selectedText: editor.selection.isEmpty ? null : doc.getText(editor.selection),
    content: doc.getText(),
  });
}
