# get_hover_info

Get type and documentation info (hover info) at a given position. Uses language server.

## Parameters

- `filePath` (string, required): Relative path to the file containing the symbol.
- `line` (number, required): 0-indexed line number.
- `column` (number, required): 0-indexed column number.

## Returns

An object containing:
- `found` (boolean): Whether hover was found.
- `hovers` (array of objects, optional): Hover results with type string/markdown content and range.
