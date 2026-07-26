import * as vscode from 'vscode';
import { getWorkspaceRoot, explanationDecorationType } from './context';

export async function explainCodeInline(
  filePath: string,
  startLine?: number,
  endLine?: number,
  explanation?: string,
): Promise<string> {
  const root = getWorkspaceRoot();
  if (!root) { return JSON.stringify({ error: 'No workspace open' }); }
  if (!startLine || !endLine || !explanation) {
    return JSON.stringify({ error: 'Missing required params: filePath, startLine, endLine, explanation' });
  }

  try {
    const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
    const doc = await vscode.workspace.openTextDocument(uri);
    const editor = await vscode.window.showTextDocument(doc);

    const startPos = new vscode.Position(startLine - 1, 0);
    const lastLineIdx = Math.min(doc.lineCount - 1, endLine - 1);
    const endPos = new vscode.Position(lastLineIdx, doc.lineAt(lastLineIdx).text.length);
    const range = new vscode.Range(startPos, endPos);

    const hoverMarkdown = new vscode.MarkdownString();
    hoverMarkdown.appendMarkdown(`### 💡 Tutor Explanation\n\n${explanation}`);
    hoverMarkdown.isTrusted = true;

    const decoration: vscode.DecorationOptions = {
      range,
      hoverMessage: hoverMarkdown,
    };

    editor.setDecorations(explanationDecorationType, [decoration]);
    editor.revealRange(range, vscode.TextEditorRevealType.InCenter);

    return JSON.stringify({ explained: true, filePath, startLine, endLine });
  } catch (error) {
    return JSON.stringify({ error: String(error) });
  }
}
