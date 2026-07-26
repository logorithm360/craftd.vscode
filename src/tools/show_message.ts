import * as vscode from 'vscode';

export async function showMessage(message: string, level?: string): Promise<string> {
  const l = level || 'info';
  if (l === 'error') {
    await vscode.window.showErrorMessage(message);
  } else if (l === 'warning') {
    await vscode.window.showWarningMessage(message);
  } else {
    await vscode.window.showInformationMessage(message);
  }
  return JSON.stringify({ shown: true });
}
