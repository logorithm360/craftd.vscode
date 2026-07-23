# find_definition

Find definition of a symbol at a given position. Uses language server.

## Parameters

- `filePath` (string, required): Relative path to the file containing the symbol.
- `line` (number, required): 0-indexed line number.
- `column` (number, required): 0-indexed column number.

## Returns

An object containing:
- `found` (boolean): Whether definition was found.
- `definitions` (array of objects): Locations of definition. Each contains `filePath`, `line` (0-indexed), and `column` (0-indexed).
- `count` (number): Total definitions found.

## Integration with Other Tools

`find_definition` traverses dependencies. It integrates with:
- **`open_file`**: After navigating to a definition, the AI opens the declaring module so the student can inspect the implementation.
- **`get_hover_info`**: Allows the AI to query symbol signature details at the source site.

## AI Codebase Understanding Strategy

Tracing source origins. Rather than searching blindly, the AI queries the language server directly to jump to type and function declarations, instantly understanding architectural roots and interfaces.
