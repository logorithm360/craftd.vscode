# get_workspace_files

Lists all files in the workspace (respects `.gitignore`). Returns relative file paths.

## Parameters

- `path` (string, optional): Subdirectory path to list. Defaults to the workspace root.

## Returns

An object containing:
- `files` (array of strings): Relative file paths.
- `count` (number): Total count of files found.
- `truncated` (boolean): Whether results were truncated (maximum limit of 100).

## Integration with Other Tools

`get_workspace_files` serves as the entrypoint for codebase exploration. It integrates seamlessly with:
- **`read_file` / `search_in_files`**: Once file paths are retrieved, the AI uses `read_file` to read contents of specific files or `search_in_files` to query strings across discovered paths.
- **`get_diagnostics`**: The AI can list files first to identify project layout, then request compilation diagnostics for the file paths.

## AI Codebase Understanding Strategy

For the AI to understand any new repository, it must first call `get_workspace_files` to map the layout (such as finding `package.json`, `tsconfig.json`, or the `src` directory structure). This mapping prevents blind text searches and lets the AI build a mental model of the project skeleton to guide subsequent surgical operations.
