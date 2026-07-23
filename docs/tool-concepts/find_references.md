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

## Integration with Other Tools

`find_references` enables graph traversal. It integrates with:
- **`read_file`**: Helps the AI look up usages of a function across different files.
- **`edit_file`**: Mandated when refactoring names to update all usage sites across the project cleanly.

## AI Codebase Understanding Strategy

Graph-based analysis. By querying all usages of a component or state handler across files, the AI can construct a precise control and data flow graph, allowing it to explain dependencies to the student with high precision.
