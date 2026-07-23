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

## Integration with Other Tools

`get_active_editor` determines where the student is working. It integrates with:
- **`insert_text` / `generate_code_inline`**: Useful to check if the student's cursor is positioned properly before inserting code template snippets.
- **`explain_code_inline`**: Once active text or cursor position is obtained, the AI can apply visual highlights and explanation widgets on target ranges.

## AI Codebase Understanding Strategy

A key context tool. It informs the AI exactly which file and lines the student is currently focusing on, enabling real-time context-aware teaching that mimics a physical tutor leaning over a student's shoulder.
