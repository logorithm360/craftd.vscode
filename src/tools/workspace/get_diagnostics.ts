import * as vscode from 'vscode';
import { ToolDefinition, ToolContext } from '../types';

const schema = {
  type: 'function' as const,
  function: {
    name: 'get_diagnostics',
    description: 'Get diagnostics (errors, warnings, hints) for a file or the entire workspace.',
    parameters: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Optional: relative file path. If omitted, returns diagnostics for all visible files.',
        },
      },
    },
  },
};

function severityLabel(s: vscode.DiagnosticSeverity): string {
  switch (s) {
    case vscode.DiagnosticSeverity.Error: return 'error';
    case vscode.DiagnosticSeverity.Warning: return 'warning';
    case vscode.DiagnosticSeverity.Information: return 'info';
    case vscode.DiagnosticSeverity.Hint: return 'hint';
    default: return 'unknown';
  }
}

function mapDiag(d: vscode.Diagnostic) {
  return {
    line: d.range.start.line + 1,
    column: d.range.start.character + 1,
    severity: severityLabel(d.severity),
    message: d.message,
    source: d.source,
    code: d.code,
  };
}

async function execute(args: Record<string, unknown>, ctx: ToolContext): Promise<string> {
  const root = ctx.workspaceRoot || '';

  if (args.filePath) {
    const uri = vscode.Uri.file(args.filePath as string);
    const items = vscode.languages.getDiagnostics(uri).map(mapDiag);
    return JSON.stringify({ filePath: args.filePath, diagnostics: items, count: items.length });
  }

  const allDiags = vscode.languages.getDiagnostics();
  const all: Record<string, unknown[]> = {};
  for (const [uri, items] of allDiags) {
    const relPath = uri.fsPath.replace(root, '').replace(/^[\\/]/, '');
    if (items.length > 0) {
      all[relPath] = items.map(mapDiag);
    }
  }
  return JSON.stringify({ diagnostics: all });
}

export const getDiagnosticsTool: ToolDefinition = { schema, execute };
