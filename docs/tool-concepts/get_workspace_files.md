# get_workspace_files

Lists all files in the workspace (respects `.gitignore`). Returns relative file paths.

## Parameters

- `path` (string, optional): Subdirectory path to list. Defaults to the workspace root.

## Returns

An object containing:
- `files` (array of strings): Relative file paths.
- `count` (number): Total count of files found.
- `truncated` (boolean): Whether results were truncated (maximum limit of 100).
