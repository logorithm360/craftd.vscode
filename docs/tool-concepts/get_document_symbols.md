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
