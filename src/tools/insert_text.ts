import * as vscode from 'vscode';

export async function insertText(text: string): Promise<string> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) { return JSON.stringify({ error: 'No active editor' }); }

  const success = await editor.edit((editBuilder) => {
    editBuilder.insert(editor.selection.active, text);
  });

  return JSON.stringify({ inserted: success });
}
