# open_file

Open a file in the editor and navigate the student to a specific line.

## Parameters

- `filePath` (string, required): Relative path to the file to open.
- `line` (number, optional): 1-indexed line number to navigate to.

## Returns

An object containing:
- `opened` (string): Succeeded relative path.
- `line` (number or null): Line navigated to.
