# Unified Architecture — Craftd AI Teaching Engine

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│  VS Code Extension                      FastAPI (port 8000)              │
│  (craftd.vscode)                        AI Engine                        │
│                                                                          │
│  ┌─────────────────────────┐           ┌──────────────────────────────┐ │
│  │ TutorWebSocketClient    │◄─WS──────►│ stream_unified_session()     │ │
│  │  - 15 extension tools   │           │  - 6 server-side tools      │ │
│  │  - sendMessage()        │           │  - phase state machine      │ │
│  └──────────┬──────────────┘           │  - orchestrator relay       │ │
│             │                          └──────────────┬───────────────┘ │
│  ┌──────────▼──────────────┐           ┌──────────────▼───────────────┐ │
│  │ ChatViewProvider        │  REST     │ compose_tutor_prompt()        │ │
│  │ AuthManager (globalState)│◄────────►│  - UNIFIED_TUTOR_ROLE        │ │
│  │ Webview (html.ts)       │           │  - pedagogy + safety         │ │
│  └─────────────────────────┘           │  - tool_guidelines (21 .md) │ │
│                                        └──────────────────────────────┘ │
│  15 EXTENSION TOOLS                    │                                │
│  workspace/ (5)                        │  6 SERVER-SIDE TOOLS           │
│  code/ (4)                             │  - save_student_profile        │
│  editor/ (4)                           │  - create_project              │
│  system/ (2)                           │  - create_section              │
│                                        │  - create_task                 │
│                                        │  - finalize_project            │
│                                        │  - generate_code_example       │
└─────────────────────────────────────────────────────────────────────────┘
```

## State Machine

The AI is the director of the student's learning path. A state machine in the database (`StudentProfile.current_phase`) tracks the current phase. Only the AI can transition phases by calling specific gating tools.

```
    ┌──────────────────┐
    │  interrogating   │  AI interviews student about experience,
    │                  │  challenges, and project goal.
    │  Tool access:    │  May call extension tools (read_file, etc.)
    │  ALL tools       │  to inspect the student's code.
    └────────┬─────────┘
             │  AI calls save_student_profile()
             ▼
    ┌──────────────────┐
    │   planning       │  AI creates project structure with
    │                  │  create_project → create_section → create_task.
    │  Tool access:    │  Student can review and provide feedback.
    │  ALL tools       │  Project is NOT final until student agrees.
    └────────┬─────────┘
             │  AI calls finalize_project()
             ▼
    ┌──────────────────┐
    │   teaching       │  Student works on tasks. AI teaches
    │                  │  each step: reads code, checks diagnostics,
    │  Tool access:    │  explains concepts, generates examples.
    │  ALL tools       │  When all tasks complete → transition.
    └────────┬─────────┘
             │  All tasks passed
             ▼
    ┌──────────────────┐
    │   complete       │  Project finished. AI summarizes learning,
    │                  │  suggests next steps.
    └──────────────────┘
```

### Phase transitions

| From | To | Trigger tool | Effect |
|------|----|-------------|--------|
| `interrogating` | `planning` | `save_student_profile()` | Saves interview data to `StudentProfile`. Locks phase - student can't skip. |
| `planning` | `teaching` | `finalize_project()` | Marks project as `in_progress`. Returns `project_created` event with full structure. |
| `teaching` | `complete` | All tasks passed | (Future) Summarizes progress. |
| `teaching` | `planning` | Student requests additions | AI can call planning tools again. |

### Key rule: The student controls the CODE, the AI controls the PATH

- Student decides what to build (input during interrogation)
- Student writes code (during teaching)
- Student asks questions, requests clarification

- AI decides when enough information is gathered (by calling `save_student_profile`)
- AI decides the project structure (by calling planning tools)
- AI decides when the plan is ready (by calling `finalize_project`)
- AI decides teaching pace and progression

## WebSocket Protocol

### Connection

```
ws://host:8000/ws/teaching/session?token=<JWT>
```

### Message flow

```
Client → Server:  { "type": "register_tools", "tools": [...15 schemas], "task_id"?: "..." }
Server → Client:  { "type": "phase_transition", "phase": "interrogating" }
Server → Client:  { "type": "info", "content": "Tutor ready — current phase: interrogating" }

# --- Multi-turn conversation ---
Client → Server:  { "type": "message", "content": "Hi, I want to build..." }
Server → Client:  { "type": "token", "content": "I'd love to help!" }  (streamed)
Server → Client:  { "type": "token", "content": " What's your experience..." }
Server → Client:  { "type": "done", "content": "full response text..." }

# --- Tool call (extension) ---
Server → Client:  { "type": "info", "content": "Executing tool: read_file" }
Server → Client:  { "type": "tool_call", "tool_call_id": "call_1", "name": "read_file", "arguments": { "filePath": "src/App.tsx" } }
Client → Server:  { "type": "tool_result", "tool_call_id": "call_1", "result": "..." }

# --- Tool call (server-side, transparent) ---
Server → Client:  { "type": "info", "content": "Profile saved: familiar" }
Server → Client:  { "type": "phase_transition", "phase": "planning" }

# --- Project finalized ---
Server → Client:  { "type": "info", "content": "Section: Project Setup" }
Server → Client:  { "type": "project_created", "project": { "id": "...", "title": "...", "sections": [...] } }
Server → Client:  { "type": "phase_transition", "phase": "teaching" }

# --- Code example ---
Server → Client:  { "type": "code_example", "language": "tsx", "code": "function..." }

# --- Error ---
Server → Client:  { "type": "error", "content": "..." }
```

## Tool Inventory

### Extension tools (15 — run in VS Code)

**Workspace (src/tools/workspace/):**

| Tool | Description | VS Code API |
|------|-------------|-------------|
| `get_workspace_files` | List files in the workspace | `workspace.findFiles()` |
| `read_file` | Read file contents | `workspace.fs.readFile()` |
| `get_active_editor` | Get current editor state | `window.activeTextEditor` |
| `get_diagnostics` | Get errors/warnings | `languages.getDiagnostics()` |
| `search_in_files` | Search across files | `workspace.findFiles()` + line scan |

**Code understanding (src/tools/code/):**

| Tool | Description | VS Code API |
|------|-------------|-------------|
| `find_definition` | Go to definition of a symbol | `commands.executeCommand('vscode.executeDefinitionProvider')` |
| `find_references` | Find all usages of a symbol | `commands.executeCommand('vscode.executeReferenceProvider')` |
| `get_document_symbols` | Get file outline | `commands.executeCommand('vscode.executeDocumentSymbolProvider')` |
| `get_hover_info` | Get type info at position | `commands.executeCommand('vscode.executeHoverProvider')` |

**Editor (src/tools/editor/):**

| Tool | Description | VS Code API |
|------|-------------|-------------|
| `insert_text` | Insert at cursor | `editor.edit(insertBuilder)` |
| `open_file` | Navigate to file+line | `workspace.openTextDocument()` + `showTextDocument()` |
| `explain_code_inline` | Add comment above code | `editor.edit(insertBuilder)` |
| `generate_code_inline` | Show inline suggestion | N/A (shows in chat) |

**System (src/tools/system/):**

| Tool | Description | VS Code API |
|------|-------------|-------------|
| `show_message` | Notification popup | `window.showInformationMessage()` |
| `run_command` | Terminal command | `tasks.executeTask()` |

### Server-side tools (6 — run on FastAPI)

| Tool | Phase gate | Description | DB writes |
|------|-----------|-------------|-----------|
| `save_student_profile` | interrogating → planning | Save interview results + transition phase | `student_profiles` |
| `create_project` | planning | Create project record | `projects` |
| `create_section` | planning | Add section to project | `sections` |
| `create_task` | planning | Add task to section | `tasks` |
| `finalize_project` | planning → teaching | Lock project, return full structure | `projects.status = in_progress` |
| `generate_code_example` | teaching | Generate code snippet via codegen model | None (AI call) |

## System Prompt (UNIFIED_TUTOR_ROLE)

The prompt has three sections that adapt based on the current phase:

```
You are a frontend engineering tutor guiding students through a complete learning journey.

=== CURRENT PHASE: {phase} ===

PHASE BEHAVIOR — adapt to the current phase:

interrogating — ...
planning — ...
teaching — ...

GENERAL RULES (all phases):
- Call ONE tool at a time.
- After reading code, explain what you found.
- Never call insert_text to write the full solution.
```

Plus dynamic sections:
- Pedagogical framework (based on `{skill_level}`)
- Safety constraints
- Tool guidelines (all 21 `.md` files, only if extension tools are registered)

## State persistence

### StudentProfile table (ai_engine.student_profiles)

| Column | Type | Usage |
|--------|------|-------|
| `user_id` | VARCHAR(64) | JWT subject, unique |
| `self_reported_skill` | VARCHAR(32) | none / familiar / experienced |
| `challenges` | JSONB | Array of challenge areas |
| `project_goal` | VARCHAR(512) | What the student wants to build |
| `learning_objectives` | JSONB | Array of learning goals |
| `interview_transcript` | JSONB | Full Q&A from interrogation |
| `current_phase` | VARCHAR(32) | State machine phase |

### Session resumption

When a student reconnects, the WS handler:
1. Reads the existing `StudentProfile` from DB
2. Sets `current_phase` to whatever was saved
3. If in `planning` or `teaching`, loads the latest in-progress project
4. Sends `phase_transition` event so the webview shows the correct phase
5. The AI picks up where the student left off

## File reference

### Backend

```
backend-server/
├── app/
│   ├── core/prompts/
│   │   ├── __init__.py            compose_tutor_prompt()
│   │   ├── roles.py               UNIFIED_TUTOR_ROLE
│   │   ├── guidelines.py          TOOL_USAGE = compose_tool_guidelines()
│   │   ├── tool_guidelines/       21 .md files (one per tool)
│   │   │   ├── __init__.py        compose_tool_guidelines()
│   │   │   ├── read_file.md
│   │   │   ├── find_definition.md
│   │   │   ├── create_project.md
│   │   │   └── ... (21 total)
│   ├── api/routes/teaching_ws.py  Unified WS endpoint
│   ├── services/teaching.py       stream_unified_session()
│   ├── models/user.py             StudentProfile model
├── scripts/migrate_student_profiles.sql
```

### Extension

```
craftd.vscode/src/
├── tools/
│   ├── types.ts                   ToolDefinition + ToolContext
│   ├── index.ts                   Registry + executeToolCall()
│   ├── workspace/*.ts             5 files
│   ├── code/*.ts                  4 files
│   ├── editor/*.ts                4 files
│   └── system/*.ts                2 files
├── wsClient.ts                    TutorWebSocketClient (single WS)
├── webview/
│   ├── provider.ts                ChatViewProvider
│   └── html.ts                    v3 minimal webview UI
├── auth/
│   ├── auth-manager.ts            Token CRUD via globalState
│   └── api-client.ts              HTTP client with Bearer auth
└── extension.ts                   Activation, commands
```
