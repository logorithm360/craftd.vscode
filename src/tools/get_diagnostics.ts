import * as vscode from 'vscode';
import { getWorkspaceRoot } from './context';

function severityLabel(s: vscode.DiagnosticSeverity): string {
  switch (s) {
    case vscode.DiagnosticSeverity.Error: return 'error';
    case vscode.DiagnosticSeverity.Warning: return 'warning';
    case vscode.DiagnosticSeverity.Information: return 'info';
    case vscode.DiagnosticSeverity.Hint: return 'hint';
    default: return 'unknown';
  }
}

export async function getDiagnostics(filePath?: string): Promise<string> {
  const root = getWorkspaceRoot() || '';

  const mapDiag = (d: vscode.Diagnostic) => ({
    line: d.range.start.line + 1,
    column: d.range.start.character + 1,
    severity: severityLabel(d.severity),
    message: d.message,
    source: d.source,
    code: d.code,
  });

  if (filePath) {
    const uri = vscode.Uri.file(filePath);
    const items = vscode.languages.getDiagnostics(uri).map(mapDiag);
    return JSON.stringify({ filePath, diagnostics: items, count: items.length });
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
