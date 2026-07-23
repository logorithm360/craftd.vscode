# replace_lines

Replace a range of lines in a file by line number. Lines are 1-indexed. Use this when you know exact line numbers from a previous `read_file` call.

## Parameters

- `filePath` (string, required): Relative path to the file.
- `startLine` (number, required): First line to replace (1-indexed, inclusive).
- `endLine` (number, required): Last line to replace (1-indexed, inclusive).
- `newText` (string, required): The replacement text (can be multiple lines).

## Returns

An object containing:
- `success` (boolean): Whether the line replacement succeeded.
- `filePath` (string): Path to the modified file.
- `startLine` (number): The start of the replaced range.
- `endLine` (number): The end of the replaced range.
- `newLineCount` (number): Count of lines in the replacement text.

## Integration with Other Tools

`replace_lines` is an alternative line surgery tool. It integrates with:
- **`read_file`**: Absolutely required beforehand to ensure that line indices have not shifted due to prior edits.
- **`get_diagnostics`**: Helpful when compiler issues specify exact lines. The AI targets those lines and replaces them cleanly.

## AI Codebase Understanding Strategy

Line index replacement is highly precise when working with LSP diagnostics that output exact line-number spans. By knowing the line indices, the AI avoids text collision risks and can surgically inject target code blocks directly.
