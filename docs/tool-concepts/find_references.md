# find_references

Find all references to a symbol at a given position. Uses language server.

## Parameters

- `filePath` (string, required): Relative path to the file containing the symbol.
- `line` (number, required): 0-indexed line number.
- `column` (number, required): 0-indexed column number.

## Returns

An object containing:
- `found` (boolean): Whether references were found.
- `references` (array of objects): References found. Each contains `filePath`, `line` (0-indexed), and `column` (0-indexed).
- `count` (number): Total references found.
- `summary` (string): Distinct list of relative file paths.
