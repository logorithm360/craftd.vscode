import * as vscode from 'vscode';

export async function generateCodeInline(code: string): Promise<string> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) { return JSON.stringify({ error: 'No active editor' }); }
  const success = await editor.edit((editBuilder) => {
    editBuilder.insert(editor.selection.active, code);
  });
  if (success) {
    // Reveal the inserted code
    const pos = editor.selection.active;
    editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
  }
  return JSON.stringify({ inserted: success });
}
