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

## Integration with Other Tools

`get_hover_info` queries symbol metadata. It integrates with:
- **`get_diagnostics`**: Explains underlying types for variables flagged with diagnostics.
- **`explain_code_inline`**: Fetches correct type descriptions to output clean tutor hovers.

## AI Codebase Understanding Strategy

Saves compiler parsing time. By calling `get_hover_info`, the AI receives types, function parameters, and JSDoc explanations directly from TypeScript/LSP compiler indices, allowing immediate code comprehension.
