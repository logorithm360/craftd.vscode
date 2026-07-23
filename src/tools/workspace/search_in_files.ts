import * as vscode from 'vscode';
import { ToolDefinition, ToolContext } from '../types';

const schema = {
  type: 'function' as const,
  function: {
    name: 'search_in_files',
    description: 'Search for a pattern across project files.',
    parameters: {
      type: 'object',
      properties: {
        pattern: {
          type: 'string',
          description: 'The search pattern (literal string, not regex).',
        },
        filePattern: {
          type: 'string',
          description: 'Optional: glob pattern to filter files (e.g. "*.tsx"). Defaults to all text files.',
        },
      },
      required: ['pattern'],
    },
  },
};

async function execute(args: Record<string, unknown>, ctx: ToolContext): Promise<string> {
  const root = ctx.workspaceRoot;
  if (!root) {return JSON.stringify({ error: 'No workspace open' });}

  const pattern = args.pattern as string;
  const filePattern = args.filePattern as string | undefined;
  const include = filePattern ? `**/${filePattern}` : '**/*.{ts,tsx,js,jsx,css,html,json,md}';
  const results: Array<{ file: string; line: number; text: string }> = [];

  try {
    const files = await vscode.workspace.findFiles(
      new vscode.RelativePattern(root, include),
      '**/node_modules/**',
      200,
    );

    for (const fileUri of files) {
      try {
        const raw = await vscode.workspace.fs.readFile(fileUri);
        const content = new TextDecoder('utf-8').decode(raw);
        const lines = content.split('\n');
        const relPath = fileUri.fsPath.replace(root, '').replace(/^[\\/]/, '');

        for (let i = 0; i < lines.length; i++) {
          if (lines[i].includes(pattern)) {
            results.push({ file: relPath, line: i + 1, text: lines[i].trim().substring(0, 200) });
          }
        }
      } catch {
        // skip unreadable files
      }
    }
  } catch {
    // findFiles failed
  }

  return JSON.stringify({
    pattern,
    matches: results.slice(0, 50),
    count: results.length,
    truncated: results.length > 50,
  });
}

export const searchInFilesTool: ToolDefinition = { schema, execute };
