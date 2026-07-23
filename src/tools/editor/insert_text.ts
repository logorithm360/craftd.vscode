import * as vscode from 'vscode';
import { ToolDefinition, ToolContext } from '../types';

const schema = {
  type: 'function' as const,
  function: {
    name: 'insert_text',
    description: 'Insert text at the cursor position in the active editor. Use sparingly — only for small fixes the student has already attempted.',
    parameters: {
      type: 'object',
      properties: {
        text: {
          type: 'string',
          description: 'The text to insert at the cursor.',
        },
      },
      required: ['text'],
    },
  },
};

async function execute(args: Record<string, unknown>, _ctx: ToolContext): Promise<string> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {return JSON.stringify({ error: 'No active editor' });}

  const text = args.text as string;
  const success = await editor.edit((editBuilder) => {
    editBuilder.insert(editor.selection.active, text);
  });

  return JSON.stringify({ inserted: success });
}

export const insertTextTool: ToolDefinition = { schema, execute };
