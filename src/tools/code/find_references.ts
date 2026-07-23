import * as vscode from 'vscode';
import { ToolDefinition, ToolContext } from '../types';

const schema = {
  type: 'function' as const,
  function: {
    name: 'find_references',
    description: 'Find all references to a symbol at a given position. Use to understand how a function, variable, or type is used across the project.',
    parameters: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Relative path to the file containing the symbol reference.',
        },
        line: {
          type: 'number',
          description: '0-indexed line number where the symbol is referenced.',
        },
        column: {
          type: 'number',
          description: '0-indexed column number where the symbol is referenced.',
        },
      },
      required: ['filePath', 'line', 'column'],
    },
  },
};

async function execute(args: Record<string, unknown>, ctx: ToolContext): Promise<string> {
  const root = ctx.workspaceRoot;
  if (!root) {return JSON.stringify({ error: 'No workspace open' });}

  const filePath = args.filePath as string;
  const line = args.line as number;
  const column = args.column as number;

  try {
    const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
    const position = new vscode.Position(line, column);

    const refs = await vscode.commands.executeCommand<any[]>(
      'vscode.executeReferenceProvider',
      uri,
      position,
    );

    if (!refs || refs.length === 0) {
      return JSON.stringify({ found: false, message: 'No references found' });
    }

    const references = refs.map((r) => ({
      filePath: vscode.workspace.asRelativePath(r.uri),
      line: r.range?.start?.line + 1 || 1,
      column: r.range?.start?.character + 1 || 1,
    }));

    return JSON.stringify({
      found: true,
      references,
      count: references.length,
      summary: uniqueFiles(references).join(', '),
    });
  } catch (error) {
    return JSON.stringify({ error: String(error) });
  }
}

function uniqueFiles(refs: Array<{ filePath: string }>): string[] {
  const seen = new Set<string>();
  return refs.filter((r) => {
    const dup = seen.has(r.filePath);
    seen.add(r.filePath);
    return !dup;
  }).map((r) => `${r.filePath}`);
}

export const findReferencesTool: ToolDefinition = { schema, execute };
