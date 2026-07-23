# write_file

Write content to a file, creating or overwriting it. Use this to create new files or replace small files entirely. For targeted edits, use `edit_file` instead.

## Parameters

- `filePath` (string, required): Relative path to the file within the workspace.
- `content` (string, required): The full file content to write.

## Returns

An object containing:
- `success` (boolean): Whether the file was written successfully.
- `filePath` (string): The relative file path written.
- `bytesWritten` (number): Number of bytes written to the file.

## Integration with Other Tools

`write_file` is used for greenfield creations. It integrates with:
- **`get_workspace_files`**: Helps the AI determine where a new file belongs (e.g., placing a new React component under `src/components/`).
- **`open_file`**: After writing a brand new file, the AI opens it in the workspace and takes the student directly to the newly crafted template.

## AI Codebase Understanding Strategy

When the AI writes entire boilerplate codes or config structures, writing the whole file at once is faster and less error-prone than applying line replacements. Overwriting small helper configuration files ensures clean template generation.
