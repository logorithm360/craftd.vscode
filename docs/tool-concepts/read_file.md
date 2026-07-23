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
