import * as vscode from 'vscode';
import { ToolDefinition, ToolContext } from '../types';

const schema = {
  type: 'function' as const,
  function: {
    name: 'get_document_symbols',
    description: 'List all top-level symbols (classes, functions, types, exports) in a document. Use to get a quick overview of a file structure.',
    parameters: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Relative path to the file to inspect.',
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

  try {
    const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
    const symbols = await vscode.commands.executeCommand<any[]>(
      'vscode.executeDocumentSymbolProvider',
      uri,
    );

    if (!symbols || symbols.length === 0) {
      return JSON.stringify({ found: false, message: 'No symbols found in document' });
    }

    function flattenSymbols(symList: any[], parentName = ''): any[] {
      const result: any[] = [];
      for (const s of symList) {
        const name = parentName ? `${parentName}.${s.name}` : s.name;
        result.push({
          name,
          kind: symbolKindLabel(s.kind),
          line: s.range?.start?.line + 1,
          detail: s.detail || undefined,
        });
        if (s.children && s.children.length > 0) {
          result.push(...flattenSymbols(s.children, name));
        }
      }
      return result;
    }

    const flat = flattenSymbols(symbols);
    return JSON.stringify({ found: true, symbols: flat, count: flat.length });
  } catch (error) {
    return JSON.stringify({ error: String(error) });
  }
}

function symbolKindLabel(kind: number): string {
  const labels: Record<number, string> = {
    0: 'File', 1: 'Module', 2: 'Namespace', 3: 'Package', 4: 'Class',
    5: 'Method', 6: 'Property', 7: 'Field', 8: 'Constructor', 9: 'Enum',
    10: 'Interface', 11: 'Function', 12: 'Variable', 13: 'Constant',
    14: 'String', 15: 'Number', 16: 'Boolean', 17: 'Array', 18: 'Object',
    19: 'Key', 20: 'Null', 21: 'EnumMember', 22: 'Struct', 23: 'Event',
    24: 'Operator', 25: 'TypeParameter',
  };
  return labels[kind] || 'Unknown';
}

export const getDocumentSymbolsTool: ToolDefinition = { schema, execute };
