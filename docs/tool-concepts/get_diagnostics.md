# get_diagnostics

Get diagnostics (errors, warnings, hints) for a file or the entire workspace.

## Parameters

- `filePath` (string, optional): Relative file path. If omitted, returns diagnostics for all files in the active editor group.

## Returns

An object containing:
- `filePath` (string, only if filePath was passed): The requested file path.
- `diagnostics` (array or object): If `filePath` is provided, contains list of diagnostic items (line, column, severity, message, source, code). If not, maps relative file paths to list of diagnostics.
- `count` (number, optional): Total count of diagnostics for target file.

## Integration with Other Tools

`get_diagnostics` feeds the debugger. It integrates with:
- **`read_file`**: Once diagnostic ranges are isolated, the AI uses `read_file` to fetch the offending line of code.
- **`replace_lines` / `edit_file`**: Helps the AI target precise edits to resolve types/syntax errors reported by compiler diagnostics.

## AI Codebase Understanding Strategy

A powerful static analysis helper. It lets the AI query compiling issues immediately without waiting for a manual terminal run, helping the tutor identify exact lines where the student made bugs or typos.
