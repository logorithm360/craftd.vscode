import * as vscode from 'vscode';
import { ToolDefinition, ToolContext, ToolSchema } from './types';

// Workspace tools
import { getWorkspaceFilesTool } from './workspace/get_workspace_files';
import { readFileTool } from './workspace/read_file';
import { getActiveEditorTool } from './workspace/get_active_editor';
import { getDiagnosticsTool } from './workspace/get_diagnostics';
import { searchInFilesTool } from './workspace/search_in_files';

// Code understanding tools
import { findDefinitionTool } from './code/find_definition';
import { findReferencesTool } from './code/find_references';
import { getDocumentSymbolsTool } from './code/get_document_symbols';
import { getHoverInfoTool } from './code/get_hover_info';

// Editor tools
import { insertTextTool } from './editor/insert_text';
import { openFileTool } from './editor/open_file';
import { explainCodeInlineTool } from './editor/explain_code_inline';
import { generateCodeInlineTool } from './editor/generate_code_inline';

// System tools
import { showMessageTool } from './system/show_message';
import { runCommandTool } from './system/run_command';

const allTools: ToolDefinition[] = [
  // Workspace — understanding the project
  getWorkspaceFilesTool,
  readFileTool,
  getActiveEditorTool,
  getDiagnosticsTool,
  searchInFilesTool,
  // Code — symbol navigation and types
  findDefinitionTool,
  findReferencesTool,
  getDocumentSymbolsTool,
  getHoverInfoTool,
  // Editor — modifying and navigating
  insertTextTool,
  openFileTool,
  explainCodeInlineTool,
  generateCodeInlineTool,
  // System — notifications and execution
  showMessageTool,
  runCommandTool,
];

/** All tool schemas for registration with the teacher model. */
export const EXTENSION_TOOLS: ToolSchema[] = allTools.map((t) => t.schema);

/** Create a ToolContext from the current VS Code workspace state. */
export function createToolContext(output: vscode.OutputChannel): ToolContext {
  const folders = vscode.workspace.workspaceFolders;
  return {
    workspaceRoot: folders ? folders[0].uri.fsPath : undefined,
    output,
  };
}

/** Execute a tool by name with the given args and context. */
export async function executeToolCall(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolContext,
): Promise<string> {
  const tool = allTools.find((t) => t.schema.function.name === name);
  if (!tool) {
    return JSON.stringify({ error: `Unknown tool: ${name}` });
  }
  try {
    return await tool.execute(args, ctx);
  } catch (error) {
    return JSON.stringify({ error: String(error) });
  }
}
