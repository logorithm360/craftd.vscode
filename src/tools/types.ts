import * as vscode from 'vscode';

export interface ToolSchema {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: {
      type: string;
      properties: Record<string, unknown>;
      required?: string[];
    };
  };
}

export interface ToolContext {
  workspaceRoot: string | undefined;
  output: vscode.OutputChannel;
}

export interface ToolDefinition {
  schema: ToolSchema;
  execute(args: Record<string, unknown>, ctx: ToolContext): Promise<string>;
}
