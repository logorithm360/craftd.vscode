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

## Integration with Other Tools

`explain_code_inline` provides visual and contextual explanations. It integrates with:
- **`open_file`**: The AI typically calls `open_file` first to ensure the student is looking at the correct file, then overlays the inline decoration.
- **`get_diagnostics`**: Explains problematic code directly next to TS compiler diagnostic reports.

## AI Codebase Understanding Strategy

A non-invasive pedagogical tool. Instead of injecting text comments that modify the source file directly, `explain_code_inline` uses VS Code visual decorations. Hovering over the highlighted lines shows the AI explanation in a pristine Markdown hover box, keeping the source code perfectly clean.
