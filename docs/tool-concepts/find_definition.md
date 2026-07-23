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
