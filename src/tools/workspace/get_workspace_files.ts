import * as vscode from 'vscode';
import { ToolDefinition, ToolContext } from '../types';

const schema = {
  type: 'function' as const,
  function: {
    name: 'get_workspace_files',
    description: 'List all files in the workspace (respects .gitignore). Returns relative file paths.',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Optional: subdirectory path to list. Defaults to workspace root.',
        },
      },
    },
  },
};

async function execute(args: Record<string, unknown>, ctx: ToolContext): Promise<string> {
  const root = ctx.workspaceRoot;
  if (!root) {return JSON.stringify({ error: 'No workspace open' });}

  const subPath = args.path as string | undefined;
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

export const getWorkspaceFilesTool: ToolDefinition = { schema, execute };
