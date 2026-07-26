# get_document_symbols

List symbols (classes, functions, methods, variables) in a document. Uses language server.

## Parameters

- `filePath` (string, required): Relative path to the file.

## Returns

An object containing:
- `found` (boolean): Whether symbols were found.
- `symbols` (array of objects): List of symbol entries. Each entry contains:
  - `name` (string): Symbol name (e.g., recursive full name `Button.handleClick`).
  - `kind` (string): VS Code symbol kind string (e.g., `Class`, `Function`, `Method`).
  - `line` (number): 1-indexed start line.
  - `detail` (string): Detailed information or container context.
- `count` (number): Total symbols count.

## Integration with Other Tools

`get_document_symbols` audits file layout. It integrates with:
- **`explain_code_inline`**: Finds functions boundaries automatically, then displays an inline highlight/hover over the whole function structure.
- **`find_definition`**: Maps symbol list scopes inside files, matching them to jump coordinates.

## AI Codebase Understanding Strategy

Avoids scrolling file text. Running `get_document_symbols` provides a structured outline of all classes, methods, and declarations inside a target file, giving the AI a blueprint of the class/module structure in milliseconds.
