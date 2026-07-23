# get_active_editor

Get the content and metadata of the currently active editor.

## Parameters

None.

## Returns

An object containing:
- `filePath` (string): Relative path of active file.
- `language` (string): VS Code language ID (e.g. `typescript`).
- `lineCount` (number): Line count of document.
- `cursorLine` (number): 1-indexed cursor line.
- `cursorColumn` (number): 1-indexed cursor column.
- `hasSelection` (boolean): Whether any text is highlighted.
- `selectedText` (string or null): The selected text.
- `content` (string): Entire active file content.
