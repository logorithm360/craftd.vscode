# get_diagnostics

Get diagnostics (errors, warnings, hints) for a file or the entire workspace.

## Parameters

- `filePath` (string, optional): Relative file path. If omitted, returns diagnostics for all files in the active editor group.

## Returns

An object containing:
- `filePath` (string, only if filePath was passed): The requested file path.
- `diagnostics` (array or object): If `filePath` is provided, contains list of diagnostic items (line, column, severity, message, source, code). If not, maps relative file paths to list of diagnostics.
- `count` (number, optional): Total count of diagnostics for target file.
