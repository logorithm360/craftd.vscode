# Tools Capability Upgrade — VS Code Extension

This document describes every in-editor tool change needed to give the AI teacher full read/write/understand capabilities over the student's code. All work is in the VS Code extension (`craftd.vscode/src/`). Prompt/markdown updates are done separately.

## Files to modify

| File | What to do |
|------|------------|
| `src/toolSchemas.ts` | Add/edit tool schemas (OpenAI function-calling format) |
| `src/wsClient.ts` | Add/update tool handler methods + `runExtensionTool()` switch |
| `src/webview/provider.ts` | Minor: call `wsClient.disconnect()` on reconnection edge cases |

No backend changes needed — extension tools route transparently through `tool_orchestrator.py`.

---

## Three-step pattern for adding any new tool

1. **Schema** — Add a `ToolSchema` object to `EXTENSION_TOOLS` array in `toolSchemas.ts`
2. **Handler** — Add a `case` in `runExtensionTool()` switch + implement the private method in `wsClient.ts`
3. **Guideline** — Add a markdown file in `backend-server/app/core/prompts/tool_guidelines/<tool_name>.md` (done separately)

---

## New tools to add

### 1. `edit_file` — Replace exact text in a file

The most critical missing tool. Lets the teacher surgically edit lines without rewriting the whole file.

**Schema** (`toolSchemas.ts`):
```typescript
{
  type: 'function',
  function: {
    name: 'edit_file',
    description: 'Replace specific text in a file. Use read_file first to get current content. The oldString must match exactly — include surrounding context for uniqueness when needed.',
    parameters: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Relative path to the file within the workspace.',
        },
        oldString: {
          type: 'string',
          description: 'The exact text to replace (must match file contents exactly).',
        },
        newString: {
          type: 'string',
          description: 'The replacement text.',
        },
      },
      required: ['filePath', 'oldString', 'newString'],
    },
  },
}
```

**Handler** (`wsClient.ts` — add method + switch case):
- Read the file via `workspace.fs.readFile()`
- Convert to string, verify `oldString` exists exactly once (or more with `replaceAll`)
- Use `TextDecoder` + string replace, write back via `workspace.fs.writeFile()`
- Return `{ success: true, replacedCount: N }` or `{ error: "oldString not found" }`

**VS Code API:** `workspace.fs.writeFile(uri, new Uint8Array(...))`

```typescript
private async editFile(filePath: string, oldString: string, newString: string): Promise<string> {
  const root = this.getWorkspaceRoot();
  if (!root) return JSON.stringify({ error: 'No workspace open' });
  const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
  const raw = await vscode.workspace.fs.readFile(uri);
  const content = new TextDecoder('utf-8').decode(raw);
  if (!content.includes(oldString)) {
    return JSON.stringify({ error: 'oldString not found in file' });
  }
  const updated = content.replace(oldString, newString);
  await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(updated));
  return JSON.stringify({ success: true, filePath, replacedCount: 1 });
}
```

---

### 2. `write_file` — Write/replace entire file content

For creating new files or replacing small files in one shot.

**Schema:**
```typescript
{
  type: 'function',
  function: {
    name: 'write_file',
    description: 'Write content to a file, creating or overwriting it. Use this to create new files or replace small files entirely. For targeted edits, use edit_file instead.',
    parameters: {
      type: 'object',
      properties: {
        filePath: {
          type: 'string',
          description: 'Relative path to the file within the workspace.',
        },
        content: {
          type: 'string',
          description: 'The full file content to write.',
        },
      },
      required: ['filePath', 'content'],
    },
  },
}
```

**Handler:**
- Use `workspace.fs.writeFile()` — same as `editFile` but simpler
- Return `{ success: true, filePath, bytesWritten: N }`

---

### 3. `replace_lines` — Replace a range of lines by line number

Alternative to `edit_file` for when the teacher knows line numbers (e.g., from `read_file` or `get_diagnostics`).

> **Consideration:** `edit_file` is usually better since line numbers shift after edits. Use this only when `oldString` matching is impractical.

**Schema:**
```typescript
{
  type: 'function',
  function: {
    name: 'replace_lines',
    description: 'Replace a range of lines in a file by line number. Lines are 1-indexed. Use this when you know exact line numbers from a previous read_file call.',
    parameters: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Relative path to the file.' },
        startLine: { type: 'number', description: 'First line to replace (1-indexed, inclusive).' },
        endLine: { type: 'number', description: 'Last line to replace (1-indexed, inclusive).' },
        newText: { type: 'string', description: 'The replacement text (can be multiple lines).' },
      },
      required: ['filePath', 'startLine', 'endLine', 'newText'],
    },
  },
}
```

**Handler:**
- Read file, split by `\n`, splice the range, join, write back
- Return `{ success: true, filePath, startLine, endLine, newLineCount: N }`

---

## Language server tools (documented but unimplemented)

These 4 tools have markdown guidelines already — the AI is told about them but they return `"Unknown tool"`. Each needs a schema + handler to work.

### 4. `find_references` — Find all references to a symbol

**VS Code API:** `vscode.commands.executeCommand('vscode.executeReferenceProvider', uri, position)`

**Schema** (already matches existing guideline):
```typescript
{
  type: 'function',
  function: {
    name: 'find_references',
    description: 'Find all references to a symbol at a given position. Uses language server.',
    parameters: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Relative path to the file containing the symbol.' },
        line: { type: 'number', description: '0-indexed line number.' },
        column: { type: 'number', description: '0-indexed column number.' },
      },
      required: ['filePath', 'line', 'column'],
    },
  },
}
```

**Handler:**
```typescript
private async findReferences(filePath: string, line: number, column: number): Promise<string> {
  const root = this.getWorkspaceRoot();
  if (!root) return JSON.stringify({ error: 'No workspace open' });
  const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
  const pos = new vscode.Position(line, column);
  const refs = await vscode.commands.executeCommand<vscode.Location[]>(
    'vscode.executeReferenceProvider', uri, pos,
  );
  if (!refs) return JSON.stringify({ found: false, references: [] });
  const result = refs.map(r => ({
    filePath: vscode.workspace.asRelativePath(r.uri),
    line: r.range.start.line,
    column: r.range.start.character,
  }));
  const files = [...new Set(result.map(r => r.filePath))];
  return JSON.stringify({ found: true, references: result, count: result.length, summary: files.join(', ') });
}
```

### 5. `find_definition` — Go to definition

**VS Code API:** `vscode.commands.executeCommand('vscode.executeDefinitionProvider', uri, position)`

- Parameters: same as `find_references`
- Return: `{ found: bool, definitions: [{ filePath, line, column }], count: N }`

### 6. `get_hover_info` — Get type info at position

**VS Code API:** `vscode.commands.executeCommand('vscode.executeHoverProvider', uri, position)`

Hover results contain `contents` (array of `MarkdownString` or `MarkedString`) and a `range`.

```typescript
private async getHoverInfo(filePath: string, line: number, column: number): Promise<string> {
  const root = this.getWorkspaceRoot();
  if (!root) return JSON.stringify({ error: 'No workspace open' });
  const uri = vscode.Uri.joinPath(vscode.Uri.file(root), filePath);
  const pos = new vscode.Position(line, column);
  const hovers = await vscode.commands.executeCommand<vscode.Hover[]>(
    'vscode.executeHoverProvider', uri, pos,
  );
  if (!hovers || hovers.length === 0) return JSON.stringify({ found: false });
  const result = hovers.map(h => ({
    contents: h.contents.map(c => c instanceof vscode.MarkdownString ? c.value : String(c)),
    range: h.range ? {
      startLine: h.range.start.line,
      startColumn: h.range.start.character,
      endLine: h.range.end.line,
      endColumn: h.range.end.character,
    } : null,
  }));
  return JSON.stringify({ found: true, hovers: result });
}
```

### 7. `get_document_symbols` — List symbols in a document

**VS Code API:** `vscode.commands.executeCommand('vscode.executeDocumentSymbolProvider', uri)`

Result is an array of `DocumentSymbol` — each has `name`, `kind` (enum), `detail`, `range`, `children`.

```typescript
// Hint: flatten children recursively to give the AI nested symbol names like "Button.handleClick"
function flattenSymbols(symbols: vscode.DocumentSymbol[], prefix = ''): Array<{ name: string; kind: string; line: number; detail: string }> {
  const result: Array<{ name: string; kind: string; line: number; detail: string }> = [];
  for (const s of symbols) {
    const fullName = prefix ? `${prefix}.${s.name}` : s.name;
    result.push({ name: fullName, kind: vscode.SymbolKind[s.kind], line: s.range.start.line + 1, detail: s.detail || '' });
    result.push(...flattenSymbols(s.children, fullName));
  }
  return result;
}
```

- Parameters: `filePath` (required string)
- Return: `{ found: bool, symbols: [...], count: N }`

---

## Existing tool improvements

### 8. `run_command` — Capture stdout/stderr

**Problem:** Returns `{ executed: true }` — the AI never sees command output.

**Fix:** Replace `vscode.ShellExecution` + `vscode.Task` with `child_process.exec` from Node.js. This lets you capture stdout, stderr, and the exit code.

```typescript
import { exec } from 'child_process';
import { promisify } from 'util';
const execAsync = promisify(exec);

private async runCommand(command: string): Promise<string> {
  const forbidden = ['rm -rf', 'sudo', 'shutdown', 'docker rm', 'git push --force'];
  if (forbidden.some(f => command.toLowerCase().includes(f))) {
    return JSON.stringify({ error: 'Command blocked for safety' });
  }
  try {
    const root = this.getWorkspaceRoot();
    const { stdout, stderr } = await execAsync(command, { cwd: root, timeout: 30000, maxBuffer: 1024 * 1024 });
    return JSON.stringify({ executed: true, stdout: stdout.substring(0, 10000), stderr: stderr.substring(0, 5000), exitCode: 0 });
  } catch (error: any) {
    return JSON.stringify({
      executed: false,
      stdout: error.stdout?.substring(0, 10000) || '',
      stderr: error.stderr?.substring(0, 5000) || error.message,
      exitCode: error.code || -1,
    });
  }
}
```

> **Note:** Import `exec` from `child_process` and `promisify` from `util`. Add these at the top of `wsClient.ts`.

### 9. `generate_code_inline` — Working inline code insertion

**Problem:** No-op stub that returns a note.

**Fix:** Replace the stub with a real implementation that inserts code as a workspace edit and reveals it to the student.

**Option A — Workspace edit (simpler):**
```typescript
private async generateCodeInline(code: string): Promise<string> {
  const editor = vscode.window.activeTextEditor;
  if (!editor) return JSON.stringify({ error: 'No active editor' });
  const success = await editor.edit(editBuilder => {
    editBuilder.insert(editor.selection.active, code);
  });
  if (success) {
    // Reveal the inserted code
    const pos = editor.selection.active;
    editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
  }
  return JSON.stringify({ inserted: success });
}
```

**Option B — InlineCompletionItem (advanced, ghost text):**
- Register an `InlineCompletionItemProvider` that returns the code when the tab key is pressed
- The AI sends the code, the provider stores it, then triggers inline suggestions
- More complex but matches the tool's description of "tab-accept"

Start with Option A — it works immediately. Option B is a future enhancement.

### 10. `search_in_files` — Fix schema description mismatch

**Problem:** Schema says "regex pattern" but the implementation does `String.includes()` (literal match). The guideline correctly says "literal, not regex".

**Fix:** Change the `description` in the schema from `'regex pattern'` to `'literal string'`.

In `toolSchemas.ts`, line 87:
```
description: 'Search for a literal string across project files.',
```

No handler changes needed — the implementation is correct, the schema was wrong.

---

## Implementation checklist

### `toolSchemas.ts`
- [ ] Add `edit_file` schema (lines ~228-260)
- [ ] Add `write_file` schema
- [ ] Add `replace_lines` schema
- [ ] Add `find_references` schema
- [ ] Add `find_definition` schema
- [ ] Add `get_hover_info` schema
- [ ] Add `get_document_symbols` schema
- [ ] Fix `search_in_files` description: `'regex pattern'` → `'literal string'`
- [ ] Update `generate_code_inline` description to say "insert at cursor" not "inline suggestion"

### `wsClient.ts`
- [ ] Add `import { exec } from 'child_process'` and `import { promisify } from 'util'`
- [ ] Add `const execAsync = promisify(exec);` at module level
- [ ] Add switch cases in `runExtensionTool()` for all 7 new tools
- [ ] Add `editFile()` method
- [ ] Add `writeFile()` method
- [ ] Add `replaceLines()` method
- [ ] Add `findReferences()` method
- [ ] Add `findDefinition()` method
- [ ] Add `getHoverInfo()` method
- [ ] Add `getDocumentSymbols()` method
- [ ] Rewrite `runCommand()` to use `execAsync` instead of `vscode.Task`
- [ ] Rewrite `generateCodeInline()` to insert code via `editor.edit()`

### `package.json`
- [ ] Check that no new activation events or permissions are needed
- [ ] `edit_file`/`write_file` use `workspace.fs.writeFile` — no additional permissions needed
- [ ] `run_command` with `child_process.exec` — no additional VS Code permissions needed

---

## Verification

After implementing, run:

```bash
cd craftd.vscode
npx tsc --noEmit        # TypeScript: zero errors
npx esbuild --bundle src/extension.ts --outfile=dist/extension.js --external:vscode --format=cjs --platform=node  # Bundle succeeds
```

Start VS Code with the extension host (`F5`), open a workspace, connect to the tutor, and verify:

| Tool | Test |
|------|------|
| `edit_file` | AI edits a line; file contents change in the editor |
| `write_file` | AI creates a new file; file appears in explorer |
| `replace_lines` | AI replaces a range of lines; file updates |
| `find_references` | AI finds refs to a function; returns correct count |
| `find_definition` | AI navigates to a component definition |
| `get_hover_info` | AI explains a symbol's type |
| `get_document_symbols` | AI lists a file's symbols |
| `run_command` | AI runs `echo hello` and receives `"stdout": "hello\n"` |
| `generate_code_inline` | AI inserts code at cursor; code appears in editor |

---

## Then: prompt markdown updates

Once the extension tools are implemented, update the corresponding `.md` files in `backend-server/app/core/prompts/tool_guidelines/`:

- **New:** Create `edit_file.md`, `write_file.md`, `replace_lines.md` — follow the existing `read_file.md` format (name, description, when to use, parameters, returns)
- **Update:** `run_command.md` — change `Returns` from `{ "executed": true }` to include `stdout`, `stderr`, `exitCode`
- **Update:** `generate_code_inline.md` — reflect that inline insertion now works
- **Update:** `find_references.md`, `find_definition.md`, `get_hover_info.md`, `get_document_symbols.md` — no changes needed (they already exist)

No changes are needed to `compose_tool_guidelines()` — it loads all `.md` files automatically.
