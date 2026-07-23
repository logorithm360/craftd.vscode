# insert_text

Insert text at the cursor position in the active editor. Use sparingly — only for small fixes the student has already attempted.

## Parameters

- `text` (string, required): The text to insert at the cursor.

## Returns

An object containing:
- `inserted` (boolean): Whether insertion succeeded.

## Integration with Other Tools

`insert_text` is for quick cursor edits. It integrates with:
- **`get_active_editor`**: Prior to executing the insert, calling `get_active_editor` confirms the correct file is open and the cursor position is optimal.
- **`show_message`**: Frequently accompanied by a notification telling the student exactly what small template block has been inserted.

## AI Codebase Understanding Strategy

A lightweight UI mutation tool. Inserting code at the cursor helps tutor the student by demonstrating exact syntactical solutions on minor bugs, keeping the student engaged in the active coding session.
