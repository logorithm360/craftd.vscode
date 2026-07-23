import * as vscode from 'vscode';
import { ToolDefinition, ToolContext } from '../types';

const schema = {
  type: 'function' as const,
  function: {
    name: 'get_active_editor',
    description: 'Get the content and metadata of the currently active editor.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
};

async function execute(_args: Record<string, unknown>, ctx: ToolContext): Promise<string> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {return JSON.stringify({ error: 'No active editor' });}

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

export const getActiveEditorTool: ToolDefinition = { schema, execute };
