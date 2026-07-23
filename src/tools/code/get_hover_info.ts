import * as vscode from 'vscode';
import { ToolDefinition, ToolContext } from '../types';

const schema = {
  type: 'function' as const,
  function: {
    name: 'get_hover_info',
    description: 'Get type information, JSDoc, and inferred types at a position in a file. Use to explain what a symbol is or to understand its type.',
    parameters: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Relative path to the file containing the symbol.',
        },
        line: {
          type: 'number',
          description: '0-indexed line number of the symbol.',
        },
        column: {
          type: 'number',
          description: '0-indexed column number of the symbol.',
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

    const hovers = await vscode.commands.executeCommand<any[]>(
      'vscode.executeHoverProvider',
      uri,
      position,
    );

    if (!hovers || hovers.length === 0) {
      return JSON.stringify({ found: false, message: 'No hover info at this position' });
    }

    const results = hovers.map((h) => ({
      contents: (h.contents || []).map(serializeHoverContent),
      range: h.range
        ? {
            startLine: h.range.start.line + 1,
            startColumn: h.range.start.character + 1,
            endLine: h.range.end.line + 1,
            endColumn: h.range.end.character + 1,
          }
        : undefined,
    }));

    return JSON.stringify({ found: true, hovers: results });
  } catch (error) {
    return JSON.stringify({ error: String(error) });
  }
}

function serializeHoverContent(content: any): string {
  if (typeof content === 'string') {return content;}
  if (content?.language && content?.value) {
    return `\`\`\`${content.language}\n${content.value}\n\`\`\``;
  }
  return JSON.stringify(content);
}

export const getHoverInfoTool: ToolDefinition = { schema, execute };
