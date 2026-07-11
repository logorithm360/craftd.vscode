import * as vscode from 'vscode';
import { ToolDefinition, ToolContext } from '../types';

const schema = {
  type: 'function' as const,
  function: {
    name: 'show_message',
    description: 'Show a notification popup in VS Code.',
    parameters: {
      type: 'object',
      properties: {
        message: {
          type: 'string',
          description: 'The message to display.',
        },
        level: {
          type: 'string',
          enum: ['info', 'warning', 'error'],
          description: 'Notification severity level.',
        },
      },
      required: ['message'],
    },
  },
};

async function execute(args: Record<string, unknown>, _ctx: ToolContext): Promise<string> {
  const message = args.message as string;
  const level = (args.level as string) || 'info';

  if (level === 'error') {
    await vscode.window.showErrorMessage(message);
  } else if (level === 'warning') {
    await vscode.window.showWarningMessage(message);
  } else {
    await vscode.window.showInformationMessage(message);
  }
  return JSON.stringify({ shown: true });
}

export const showMessageTool: ToolDefinition = { schema, execute };
