# search_in_files

Search for a literal string across project files.

## Parameters

- `pattern` (string, required): The search pattern (literal string, not regex).
- `filePattern` (string, optional): Glob pattern to filter files (e.g. `*.tsx`). Defaults to all text files.

## Returns

An object containing:
- `pattern` (string): The query search string.
- `matches` (array of objects): Search matches found, capped at 50 results. Each match contains:
  - `file` (string): Relative path of the file.
  - `line` (number): 1-indexed line number of match.
  - `text` (string): Sliced matching line text.
- `count` (number): Total count of matches found.
- `truncated` (boolean): Whether results were capped (limit of 50).
