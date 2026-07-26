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

## Integration with Other Tools

`search_in_files` finds targeted snippets globally. It integrates with:
- **`read_file`**: After locating a string or symbol in various files, the AI reads context surrounding those lines with `read_file`.
- **`find_references` / `find_definition`**: Provides an initial literal fallback scan when the language server is indexing or slow.

## AI Codebase Understanding Strategy

A key tool for trace auditing. When the AI wants to find out where an event, CSS class, component name, or state variable is utilized or declared across a massive project, `search_in_files` scans globally instantly, saving token space by avoiding fetching entire directories.
