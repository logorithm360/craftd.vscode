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

## Integration with Other Tools

`edit_file` is the primary instrument of surgery. It integrates with:
- **`read_file`**: Mandated before calling `edit_file` to capture exact blocks and prevent matching failures.
- **`run_command` / `get_diagnostics`**: After making surgical changes with `edit_file`, the AI runs test/build commands or fetches code diagnostics to verify that the edit has resolved errors and compile cleanly.

## AI Codebase Understanding Strategy

Surgical modifications preserve code formatting and student files without introducing unwanted formatting changes or rewrites. By using exact old/new string blocks, the AI understands how changes impact the active scope and can explain exact modifications clearly to the learner.
