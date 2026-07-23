import * as vscode from 'vscode';
import { ToolDefinition, ToolContext } from '../types';

const schema = {
  type: 'function' as const,
  function: {
    name: 'find_definition',
    description: 'Go to the definition of a symbol at a given position. Use to understand where a component, function, type, or variable is defined.',
    parameters: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Relative path to the file containing the symbol.',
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

    const locations = await vscode.commands.executeCommand<any[]>(
      'vscode.executeDefinitionProvider',
      uri,
      position,
    );

    if (!locations || locations.length === 0) {
      return JSON.stringify({ found: false, message: 'No definition found at this position' });
    }

    const defs = locations.map((loc) => ({
      filePath: vscode.workspace.asRelativePath(loc.uri || loc.targetUri),
      line: (loc.range?.start?.line ?? (loc.targetSelectionRange?.start?.line ?? 0)) + 1,
      column: (loc.range?.start?.character ?? (loc.targetSelectionRange?.start?.character ?? 0)) + 1,
    }));

    return JSON.stringify({ found: true, definitions: defs, count: defs.length });
  } catch (error) {
    return JSON.stringify({ error: String(error) });
  }
}

export const findDefinitionTool: ToolDefinition = { schema, execute };
