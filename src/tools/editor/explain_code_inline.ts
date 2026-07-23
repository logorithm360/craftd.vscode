import * as vscode from 'vscode';
import { ToolDefinition, ToolContext } from '../types';
import { TextDecoder } from 'node:util';

const schema = {
  type: 'function' as const,
  function: {
    name: 'explain_code_inline',
    description: 'Add a brief explanatory comment above selected lines in the editor. Use sparingly — prefer chat explanations.',
    parameters: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Relative path to the file.',
        },
        startLine: {
          type: 'number',
          description: 'Start line of the code block to explain (1-indexed).',
        },
        endLine: {
          type: 'number',
          description: 'End line of the code block to explain (1-indexed).',
        },
        explanation: {
          type: 'string',
          description: 'The explanatory comment to insert above the code block.',
        },
      },
      required: ['filePath', 'startLine', 'endLine', 'explanation'],
    },
  },
};

function getCommentPrefix(languageId: string): string {
  switch (languageId) {
    case 'javascript': case 'javascriptreact': case 'typescript': case 'typescriptreact':
    case 'css': case 'scss':
      return '//';
    case 'python':
      return '#';
    default:
      return '//';
  }
}

async function execute(args: Record<string, unknown>, ctx: ToolContext): Promise<string> {
  const root = ctx.workspaceRoot;
  if (!root) {return JSON.stringify({ error: 'No workspace open' });}

  const filePath = args.filePath as string;
  const startLine = args.startLine as number;
  const endLine = args.endLine as number;
  const explanation = args.explanation as string;

  if (!startLine || !endLine || !explanation) {
    return JSON.stringify({ error: 'Missing required params: filePath, startLine, endLine, explanation' });
  }

  try {
    const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
    const doc = await vscode.workspace.openTextDocument(uri);
    const editor = await vscode.window.showTextDocument(doc);

    const commentOpen = getCommentPrefix(doc.languageId);
    const lines = explanation.split('\n').map((l) => `${commentOpen} ${l}`).join('\n') + '\n';

    const insertPos = new vscode.Position(startLine - 1, 0);
    const success = await editor.edit((editBuilder) => {
      editBuilder.insert(insertPos, lines);
    });

    return JSON.stringify({ explained: success, filePath, atLine: startLine });
  } catch (error) {
    return JSON.stringify({ error: String(error) });
  }
}

export const explainCodeInlineTool: ToolDefinition = { schema, execute };
