import * as vscode from 'vscode';
import { getWorkspaceRoot } from './context';

export async function findDefinition(filePath: string, line: number, column: number): Promise<string> {
  const root = getWorkspaceRoot();
  if (!root) { return JSON.stringify({ error: 'No workspace open' }); }
  try {
    const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
    const pos = new vscode.Position(line, column);
    const defs = await vscode.commands.executeCommand<vscode.Location | vscode.Location[] | vscode.LocationLink[]>(
      'vscode.executeDefinitionProvider', uri, pos,
    );
    if (!defs) { return JSON.stringify({ found: false, definitions: [], count: 0 }); }

    const rawDefs = Array.isArray(defs) ? defs : [defs];
    const result = rawDefs.map(d => {
      const targetUri = 'uri' in d ? d.uri : d.targetUri;
      const targetRange = 'range' in d ? d.range : d.targetRange;
      return {
        filePath: vscode.workspace.asRelativePath(targetUri),
        line: targetRange.start.line,
        column: targetRange.start.character,
      };
    });

    return JSON.stringify({ found: result.length > 0, definitions: result, count: result.length });
  } catch (error) {
    return JSON.stringify({ error: String(error) });
  }
}
