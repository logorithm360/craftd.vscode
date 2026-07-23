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
