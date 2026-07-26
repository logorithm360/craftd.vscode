# read_file

Read the contents of a file in the workspace. Supports reading specific ranges of lines.

## Parameters

- `filePath` (string, required): Relative path to the file within the workspace.
- `startLine` (number, optional): 1-indexed start line (inclusive). Defaults to 1.
- `endLine` (number, optional): 1-indexed end line (inclusive). Defaults to end of file.

## Returns

An object containing:
- `content` (string): The file contents of the requested line range.
- `path` (string): The requested file path.
- `totalLines` (number): Total number of lines in the file.
- `startLine` (number): Actual start line of returned chunk.
- `endLine` (number): Actual end line of returned chunk.

## Integration with Other Tools

`read_file` is the primary tool for detailed inspection. It integrates with:
- **`edit_file` / `replace_lines`**: Before making edits, the AI must use `read_file` to capture exact existing line content to ensure `oldString` or line index alignments are completely accurate.
- **`get_diagnostics`**: When compiler errors are reported, the AI reads lines around the error coordinates to diagnose syntax and type mismatches.

## AI Codebase Understanding Strategy

Reading files provides deep context. Instead of pulling entire large files, the AI reads targeted ranges of interest (such as configuration headers, exports, and imports) to preserve LLM token context while gathering precise information about business logic and framework patterns.
