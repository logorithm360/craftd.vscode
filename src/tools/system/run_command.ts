import * as vscode from 'vscode';
import { ToolDefinition, ToolContext } from '../types';

const schema = {
  type: 'function' as const,
  function: {
    name: 'run_command',
    description: 'Run a terminal command in the workspace. Use to check build output, run tests, or install dependencies. Avoid destructive commands.',
    parameters: {
      type: 'object',
      properties: {
        command: {
          type: 'string',
          description: 'The shell command to execute.',
        },
      },
      required: ['command'],
    },
  },
};

const FORBIDDEN_PATTERNS = ['rm -rf', 'sudo', 'shutdown', 'docker rm', 'git push --force'];

async function execute(args: Record<string, unknown>, ctx: ToolContext): Promise<string> {
  const command = args.command as string;

  if (FORBIDDEN_PATTERNS.some((f) => command.toLowerCase().includes(f))) {
    return JSON.stringify({ error: 'Command blocked for safety' });
  }

  try {
    const shell = new vscode.ShellExecution(command, { cwd: ctx.workspaceRoot });
    const task = new vscode.Task(
      { type: 'shell' },
      vscode.TaskScope.Workspace,
      'Craftd Tutor',
      'Craftd',
      shell,
    );
    await vscode.tasks.executeTask(task);
    return JSON.stringify({ executed: true });
  } catch (error) {
    return JSON.stringify({ error: String(error) });
  }
}

export const runCommandTool: ToolDefinition = { schema, execute };
