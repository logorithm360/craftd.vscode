# show_message

Show a notification popup in VS Code.

## Parameters

- `message` (string, required): The message to display.
- `level` (string, optional): Severity level (`info`, `warning`, `error`). Defaults to `info`.

## Returns

An object containing:
- `shown` (boolean): Whether notification was displayed.

## Integration with Other Tools

`show_message` is a communications channel. It integrates with:
- **`run_command`**: Let's the student know if a test suite has succeeded or failed after compilation.
- **`explain_code_inline` / `generate_code_inline`**: Guides the student's eyes to newly added inline code decorations or suggestions.

## AI Codebase Understanding Strategy

A non-disruptive way for the AI to provide high-level educational notifications, error feedback, or congratulations, facilitating interactive teaching.
