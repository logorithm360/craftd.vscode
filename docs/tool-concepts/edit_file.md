# edit_file

Replace specific text in a file. Use `read_file` first to get current content. The `oldString` must match exactly — include surrounding context for uniqueness when needed.

## Parameters

- `filePath` (string, required): Relative path to the file within the workspace.
- `oldString` (string, required): The exact text to replace (must match file contents exactly).
- `newString` (string, required): The replacement text.

## Returns

An object containing:
- `success` (boolean): Indicates whether text replacement succeeded.
- `filePath` (string): Path to the modified file.
- `replacedCount` (number): Count of replacements made (normally 1).
