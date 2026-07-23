import * as vscode from 'vscode';
import { ToolDefinition, ToolContext } from '../types';

const schema = {
  type: 'function' as const,
  function: {
    name: 'read_file',
    description: 'Read the contents of a file in the workspace.',
    parameters: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Relative path to the file within the workspace.',
        },
        startLine: {
          type: 'number',
          description: 'Optional: 1-indexed start line. Defaults to 1.',
        },
        endLine: {
          type: 'number',
          description: 'Optional: 1-indexed end line. Defaults to end of file.',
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
  const startLine = args.startLine as number | undefined;
  const endLine = args.endLine as number | undefined;

  try {
    const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
    const raw = await vscode.workspace.fs.readFile(uri);
    const content = new TextDecoder('utf-8').decode(raw);
    const lines = content.split('\n');

    const start = Math.max(1, startLine || 1) - 1;
    const end = Math.min(lines.length, endLine || lines.length);
    const sliced = lines.slice(start, end).join('\n');

    return JSON.stringify({
      content: sliced,
      path: filePath,
      totalLines: lines.length,
      startLine: start + 1,
      endLine: end,
    });
  } catch (error) {
    return JSON.stringify({ error: `Cannot read ${filePath}: ${error}` });
  }
}

export const readFileTool: ToolDefinition = { schema, execute };
