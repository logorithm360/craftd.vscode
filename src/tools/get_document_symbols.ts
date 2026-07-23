import * as vscode from 'vscode';
import { getWorkspaceRoot } from './context';

function flattenSymbols(symbols: vscode.DocumentSymbol[], prefix = ''): Array<{ name: string; kind: string; line: number; detail: string }> {
  const result: Array<{ name: string; kind: string; line: number; detail: string }> = [];
  for (const s of symbols) {
    const fullName = prefix ? `${prefix}.${s.name}` : s.name;
    result.push({ name: fullName, kind: vscode.SymbolKind[s.kind], line: s.range.start.line + 1, detail: s.detail || '' });
    if (s.children && s.children.length > 0) {
      result.push(...flattenSymbols(s.children, fullName));
    }
  }
  return result;
}

export async function getDocumentSymbols(filePath: string): Promise<string> {
  const root = getWorkspaceRoot();
  if (!root) { return JSON.stringify({ error: 'No workspace open' }); }
  try {
    const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
    const symbols = await vscode.commands.executeCommand<Array<vscode.DocumentSymbol | vscode.SymbolInformation>>(
      'vscode.executeDocumentSymbolProvider', uri,
    );
    if (!symbols || symbols.length === 0) {
      return JSON.stringify({ found: false, symbols: [], count: 0 });
    }

    const first = symbols[0];
    if ('range' in first) {
      const docSymbols = symbols as vscode.DocumentSymbol[];
      const flattened = flattenSymbols(docSymbols);
      return JSON.stringify({ found: true, symbols: flattened, count: flattened.length });
    } else {
      const symInfo = symbols as vscode.SymbolInformation[];
      const mapped = symInfo.map(s => ({
        name: s.name,
        kind: vscode.SymbolKind[s.kind],
        line: s.location.range.start.line + 1,
        detail: s.containerName || '',
      }));
      return JSON.stringify({ found: true, symbols: mapped, count: mapped.length });
    }
  } catch (error) {
    return JSON.stringify({ error: String(error) });
  }
}
