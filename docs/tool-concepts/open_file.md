# open_file

Open a file in the editor and navigate the student to a specific line.

## Parameters

- `filePath` (string, required): Relative path to the file to open.
- `line` (number, optional): 1-indexed line number to navigate to.

## Returns

An object containing:
- `opened` (string): Succeeded relative path.
- `line` (number or null): Line navigated to.

## Integration with Other Tools

`open_file` is the navigation tool. It integrates with:
- **`get_diagnostics`**: When compiler issues or errors are reported in other files, the AI uses `open_file` to bring the student directly to the problematic file and line.
- **`write_file`**: Helps navigate the student's view immediately to any newly created template files.

## AI Codebase Understanding Strategy

A key tool to direct the student's attention. Instead of asking the student to search files in the Explorer sidebar, the AI opens relevant files directly to improve the pedagogical experience.
