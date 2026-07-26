# run_command

Run a terminal command in the workspace. Use to check build output, run tests, or install dependencies. Avoid destructive commands.

## Parameters

- `command` (string, required): The shell command to execute.

## Returns

An object containing:
- `executed` (boolean): Whether command execution was attempted and run.
- `stdout` (string): Captured output from standard out (sliced to first 10,000 characters).
- `stderr` (string): Captured output from standard error (sliced to first 5,000 characters).
- `exitCode` (number): The return code of the command (0 for success).

## Integration with Other Tools

`run_command` verifies build environments. It integrates with:
- **`edit_file` / `replace_lines`**: Enables immediate compilation checks (`npm run build`) or unit tests execution (`npm test`) after performing codebase edits.
- **`show_message`**: Visual feedback popup indicating compiler status to the student.

## AI Codebase Understanding Strategy

A runtime verification mechanism. Instead of statically guessing if changes work, the AI runs actual commands, analyzing real stdout, stderr, and execution codes to achieve robust code verification.
