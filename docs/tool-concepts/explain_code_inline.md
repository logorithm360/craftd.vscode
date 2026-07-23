# explain_code_inline

Highlight selected lines of code and display an interactive explanation widget next to them when hovered.

## Parameters

- `filePath` (string, required): Relative path to the file.
- `startLine` (number, required): Start line of range (1-indexed).
- `endLine` (number, required): End line of range (1-indexed).
- `explanation` (string, required): The tutor's markdown explanation of the highlighted lines.

## Returns

An object containing:
- `explained` (boolean): Whether explanation decoration succeeded.
- `filePath` (string): Relative path to highlighted file.
- `startLine` (number): Highlighted range start.
- `endLine` (number): Highlighted range end.
