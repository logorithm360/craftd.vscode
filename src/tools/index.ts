import { getWorkspaceFiles } from './get_workspace_files';
import { readFile } from './read_file';
import { getActiveEditor } from './get_active_editor';
import { getDiagnostics } from './get_diagnostics';
import { searchInFiles } from './search_in_files';
import { insertText } from './insert_text';
import { showMessage } from './show_message';
import { openFile } from './open_file';
import { runCommand } from './run_command';
import { explainCodeInline } from './explain_code_inline';
import { generateCodeInline } from './generate_code_inline';
import { editFile } from './edit_file';
import { writeFile } from './write_file';
import { replaceLines } from './replace_lines';
import { findReferences } from './find_references';
import { findDefinition } from './find_definition';
import { getHoverInfo } from './get_hover_info';
import { getDocumentSymbols } from './get_document_symbols';

export async function runTool(name: string, args: Record<string, unknown>): Promise<string> {
  switch (name) {
    case 'get_workspace_files':
      return getWorkspaceFiles(args.path as string | undefined);
    case 'read_file':
      return readFile(
        args.filePath as string,
        args.startLine as number | undefined,
        args.endLine as number | undefined,
      );
    case 'get_active_editor':
      return getActiveEditor();
    case 'get_diagnostics':
      return getDiagnostics(args.filePath as string | undefined);
    case 'search_in_files':
      return searchInFiles(
        args.pattern as string,
        args.filePattern as string | undefined,
      );
    case 'insert_text':
      return insertText(args.text as string);
    case 'show_message':
      return showMessage(
        args.message as string,
        args.level as string | undefined,
      );
    case 'open_file':
      return openFile(
        args.filePath as string,
        args.line as number | undefined,
      );
    case 'run_command':
      return runCommand(args.command as string);
    case 'explain_code_inline':
      return explainCodeInline(
        args.filePath as string,
        args.startLine as number | undefined,
        args.endLine as number | undefined,
        args.explanation as string,
      );
    case 'generate_code_inline':
      return generateCodeInline(args.code as string);
    case 'edit_file':
      return editFile(
        args.filePath as string,
        args.oldString as string,
        args.newString as string,
      );
    case 'write_file':
      return writeFile(
        args.filePath as string,
        args.content as string,
      );
    case 'replace_lines':
      return replaceLines(
        args.filePath as string,
        args.startLine as number,
        args.endLine as number,
        args.newText as string,
      );
    case 'find_references':
      return findReferences(
        args.filePath as string,
        args.line as number,
        args.column as number,
      );
    case 'find_definition':
      return findDefinition(
        args.filePath as string,
        args.line as number,
        args.column as number,
      );
    case 'get_hover_info':
      return getHoverInfo(
        args.filePath as string,
        args.line as number,
        args.column as number,
      );
    case 'get_document_symbols':
      return getDocumentSymbols(
        args.filePath as string,
      );
    default:
      return JSON.stringify({ error: `Unknown tool: ${name}` });
  }
}
