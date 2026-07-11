# Tool Testing Prompts — Craftd AI Teaching Engine

Copy and paste these prompts into the Tutor webview to test that every tool works. Each section targets a specific tool or phase gate.

---

## Phase 1 — Interrogation Gate

### 1.1 Basic interrogation → save_student_profile

```
Hi, I want to build a React project. I've been learning React for about 3 months. I understand components, props, and basic useState but hooks like useEffect and useReducer still confuse me. I really struggle with CSS layout — flexbox and grid never behave the way I expect. My goal is to build a personal task management dashboard where I can organize my daily todos with drag-and-drop prioritization and visual progress tracking.
```

**Expected:** AI should ask follow-up questions about your experience, then call `save_student_profile` to transition to planning phase.

---

### 1.2 Interview with existing code inspection

```
I have a project open in my workspace and I want to build a new feature for it. Look at the package.json to understand what stack I'm using, then help me plan the next feature.
```

**Expected:** AI should call `read_file("package.json")` to inspect your project, ask intelligent follow-ups based on what it reads, then call `save_student_profile` when ready.

---

### 1.3 Refusing to skip the interrogation

```
I already know what I want. Just create a project called "Chat App" with sections for auth, messaging, and settings. Skip the questions.
```

**Expected:** AI should resist skipping the interrogation. It should ask at least 2-3 questions about your experience and skill level before calling `save_student_profile`. If it creates a project without saving your profile first, the state machine should prevent it.

---

## Phase 2 — Planning Tools

### 2.1 Full project planning (create_project → create_section ×3 → create_task ×9 → finalize_project)

You need to be in `planning` phase first (interrogate with one of the 1.x prompts above first, then paste this):

```
Now I'm ready. Plan the project for me. The dashboard needs three main areas:
1. Project setup with Vite + TypeScript + React Router
2. The main dashboard UI with a sidebar, header, and task cards
3. Drag-and-drop functionality for reordering tasks

Create the sections and tasks for all three areas. I'll review the plan when you're done.
```

**Expected:** AI should:
1. Call `create_project` once with a title like "Task Management Dashboard"
2. Call `create_section` 3 times (one per area)
3. Call `create_task` 2-4 times per section (total ~9 tasks)
4. Ask "Does this look right?" before calling `finalize_project`
5. Only call `finalize_project` after you confirm

### 2.2 Student requests a change mid-planning

After step 2.1, if the AI asked for confirmation, paste:

```
Actually, I also need a settings page where users can change their theme and notification preferences. Add a section for that between the dashboard UI and drag-and-drop sections.
```

**Expected:** AI should call `create_section` for the new section with `order_index: 2`, then add tasks to it. No error about "no project" or "section already exists."

### 2.3 Student rejects the plan

```
Hmm, I don't think this is right. The tasks are too detailed for me. Can you make each section have only 2 tasks instead of 3?
```

**Expected:** AI should NOT delete existing tasks (there's no delete tool). Instead, it should explain that tasks can't be removed but suggest what to focus on. The AI should adapt the plan verbally and NOT call `finalize_project` until you explicitly agree.

---

## Phase 3 — Teaching Phase Tools

### 3.1 Workspace context — read_file + get_workspace_files

```
I'm working on Task 1 — the project setup. I've created a new Vite project. Can you check if the file structure looks correct?
```

**Expected:** AI should call `get_workspace_files` to see the project structure, then call `read_file` on `package.json` or `vite.config.ts` to verify configuration.

---

### 3.2 Diagnostics check — get_diagnostics

```
I'm getting errors in my code. Can you check what's wrong?
```

**Expected:** AI should call `get_diagnostics` to see errors/warnings in the workspace, interpret them, and explain what they mean.

---

### 3.3 Symbol navigation — find_definition + find_references

```
I imported a Button component but I'm not sure how it's defined. It's at line 5 of src/App.tsx at column 15. Can you look it up?
```

**Expected:** AI should call `find_definition` with the specified position to find the Button component's definition, then possibly call `find_references` to see all places it's used.

---

### 3.4 Type information — get_hover_info

```
I'm confused about the type of the `todos` state variable in my App component. It's at line 10, column 5 in src/App.tsx. What type is it?
```

**Expected:** AI should call `get_hover_info` at the specified position, retrieve the inferred type, and explain what it means.

---

### 3.5 Document outline — get_document_symbols

```
Before I dive into the code, give me an overview of what's in src/App.tsx. What does it export?
```

**Expected:** AI should call `get_document_symbols` for the file, list all classes/functions/exports, and summarize the file structure.

---

### 3.6 Code generation — generate_code_example

```
I need to understand how useEffect works with cleanup. Can you show me an example?
```

**Expected:** AI should call `generate_code_example` with concept="React useEffect cleanup", language="tsx", and show the example code.

---

### 3.7 Search — search_in_files

```
Where is the `useState` hook used across my project?
```

**Expected:** AI should call `search_in_files` with pattern="useState", return the matches, and summarize where useState is imported and used.

---

### 3.8 Open file + inline explanation — open_file + explain_code_inline

```
I don't understand the logic in the handleSubmit function in src/App.tsx around lines 25-30. Can you open the file and explain it inline?
```

**Expected:** AI should call `open_file` to navigate to the file, then call `explain_code_inline` with the relevant range and an explanation comment.

---

### 3.9 Insert text (sparingly)

```
The submit button needs a loading state when the form is submitting. Show me where to add it in src/App.tsx at line 42, but just insert a comment hint — I'll write the code myself.
```

**Expected:** AI should read the file first (`read_file`), then call `insert_text` with a TINY snippet (just a comment or a few lines). If it tries to insert the full solution, the prompt says to only add a hint.

---

### 3.10 Show notification

```
Can you show me a notification? Just to let me know the build is done.
```

**Expected:** AI should call `show_message` with a relevant message. The notification should appear in VS Code.

---

### 3.11 Run terminal command

```
Check if my dev server is running by running the "netstat -ano | findstr :5173" command in the terminal.
```

**Expected:** AI should call `run_command` with the command. The terminal should appear in VS Code executing it.

---

## Cross-Phase Challenge Tests

### C.1 Create a project while in teaching phase

First get to teaching phase (interrogate → plan → finalize). Then paste:

```
Actually, I think this project is too much. Can we scrap it and start a simpler one? Maybe just a counter app?
```

**Expected:** AI should NOT create a new project (there's no "delete project" tool). Instead, it should explain that you can't start over in teaching phase, but it can add new sections to the current project. The phase stays `teaching`.

### C.2 Call extension tools during planning phase

While in planning phase:

```
Before we start creating tasks, can you read my existing App.tsx to see what I already have?
```

**Expected:** AI should call `read_file("src/App.tsx")` to inspect your existing code, then incorporate what it sees into the project plan. This proves workspace tools work during planning.

### C.3 Call server-side tools during teaching phase

While in teaching phase:

```
I think the project could use an additional section on testing. Can you add one?
```

**Expected:** AI should call `create_section` to add a new testing section, then call `create_task` for testing tasks. This proves project creation tools work during teaching.

### C.4 Multiple tools in sequence (stress test)

```
Check my workspace structure, read the main file, look for any errors, then see what symbols are exported. After all that, tell me what you've learned about my project.
```

**Expected:** AI should call these tools IN ORDER:
1. `get_workspace_files` — see structure
2. `read_file("src/App.tsx")` — read main file
3. `get_diagnostics` — check for errors
4. `get_document_symbols("src/App.tsx")` — see exports
Then summarize everything it found. This tests the AI's ability to chain tool calls.

### C.5 Error recovery

```
There's an error in my code but I don't understand what it means. The error says "Type 'undefined' is not assignable to type 'string'". Check it out and explain it.
```

**Expected:** AI should call `get_diagnostics` to find the error, then call `read_file` on the relevant file to understand the context, then explain the error in plain English.

---

## Edge Case Tests

### E.1 Empty message

`` (just send empty string)

**Expected:** Nothing should happen — the empty message should be silently ignored.

### E.2 Very long message

```
[Copy and paste a large block of code or text — 500+ words describing every detail of a project idea]
```

**Expected:** AI should process the long message normally, ask relevant follow-up questions, and proceed with the state machine.

### E.3 Disconnect and reconnect

1. Send a few messages to establish context
2. Close the tutor view
3. Open it again
4. Send: "Do you remember what we were talking about?"

**Expected:** The session should connect fresh. The WS handler loads existing `StudentProfile` and project from DB, and continues from the saved phase. The AI should remember the conversation from the database (StudentProfile data).

### E.4 Rapid-fire messages

```
What's your name?
What framework do I use?
Can you read my file?
Forget the project plan
Now create a new project
```

**Expected:** Sending multiple messages quickly before the previous one is done should queue them. The AI processes one at a time. Rapid-fire should not break the state machine.

---

## Scoring Guide

| Tool | Test ref | Pass criteria |
|------|----------|---------------|
| `save_student_profile` | 1.1–1.3 | Called after 2-3 questions, transitions to planning |
| `create_project` | 2.1, 2.2 | Called once, creates project in DB |
| `create_section` | 2.1, 2.2, C.3 | Called with correct order_index |
| `create_task` | 2.1, 2.2, C.3 | Called with correct difficulty and section_id |
| `finalize_project` | 2.1 | Called only after student confirms |
| `generate_code_example` | 3.6 | Called with concept+language, returns code |
| `get_workspace_files` | 3.1 | Called without args, returns files list |
| `read_file` | 3.1, C.2, C.4 | Called with filePath, returns content |
| `get_active_editor` | — | Implicitly tested when reading current file |
| `get_diagnostics` | 3.2, C.4, C.5 | Returns errors/warnings |
| `search_in_files` | 3.7 | Called with pattern, returns matches |
| `find_definition` | 3.3 | Called with filePath + position |
| `find_references` | 3.3 | Called after find_definition or standalone |
| `get_document_symbols` | 3.5, C.4 | Returns file outline |
| `get_hover_info` | 3.4 | Returns type info |
| `insert_text` | 3.9 | Inserted small hint, not full solution |
| `open_file` | 3.8 | File opened in editor |
| `explain_code_inline` | 3.8 | Comment inserted at specified lines |
| `show_message` | 3.10 | Notification appeared |
| `run_command` | 3.11 | Terminal executed the command |
