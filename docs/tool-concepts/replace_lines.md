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
