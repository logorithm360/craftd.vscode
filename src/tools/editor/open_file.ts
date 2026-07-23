import * as vscode from 'vscode';
import { ToolDefinition, ToolContext } from '../types';

const schema = {
  type: 'function' as const,
  function: {
    name: 'open_file',
    description: 'Open a file in the editor and navigate the student to a specific line.',
    parameters: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Relative path to the file to open.',
        },
        line: {
          type: 'number',
          description: 'Optional: 1-indexed line number to navigate to.',
        },
      },
      required: ['filePath'],
    },
  },
};

async function execute(args: Record<string, unknown>, ctx: ToolContext): Promise<string> {
  const root = ctx.workspaceRoot;
  if (!root) {return JSON.stringify({ error: 'No workspace open' });}

  const filePath = args.filePath as string;
  const line = args.line as number | undefined;

  try {
    const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
    const doc = await vscode.workspace.openTextDocument(uri);
    const editor = await vscode.window.showTextDocument(doc);

    if (line && line > 0) {
      const pos = new vscode.Position(line - 1, 0);
      editor.selection = new vscode.Selection(pos, pos);
      editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
    }

    return JSON.stringify({ opened: filePath, line: line || null });
  } catch (error) {
    return JSON.stringify({ error: `Cannot open ${filePath}: ${error}` });
  }
}

export const openFileTool: ToolDefinition = { schema, execute };
