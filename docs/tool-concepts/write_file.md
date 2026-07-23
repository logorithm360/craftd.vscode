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
