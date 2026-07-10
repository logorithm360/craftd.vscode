# Extension ↔ FastAPI Communication & Gaps

## Architecture Overview

```
┌──────────────────────┐                    ┌──────────────────────┐
│  VS Code Extension    │                    │  FastAPI (port 8000) │
│  (craftd.vscode)      │                    │  AI Engine           │
│                       │    REST (Bearer)   │                      │
│  ┌─────────────────┐  │ ← GET /teaching/  │  ┌────────────────┐  │
│  │ ChatViewProvider│  │    projects         │  │ teaching.py    │  │
│  │                 │  │ ← GET /teaching/  │  │ stream_project │  │
│  │ webview ───────→│  │    tasks            │  │ _creation()    │  │
│  │    html.ts      │  │                    │  └────────┬───────┘  │
│  │                 │  │    WebSocket        │           │          │
│  │ OnboardWsClient │──│ WS /ws/teaching/   │           ▼          │
│  │                 │  │    onboard          │  ┌────────────────┐  │
│  │ TutorWebSocket  │──│ WS /ws/teaching/   │  │ DeepSeek API   │  │
│  │ Client          │  │    session          │  │ v4-pro/v4-flash│  │
│  └─────────────────┘  │                    │  └────────────────┘  │
│                       │                    │                      │
│  ┌─────────────────┐  │                    │  ┌────────────────┐  │
│  │ AuthManager     │  │ JWT from           │  │ PostgreSQL     │  │
│  │ (globalState)   │  │ /teaching/dev-token│  │ (ai_engine)    │  │
│  └─────────────────┘  │                    │  └────────────────┘  │
└──────────────────────┘                    └──────────────────────┘
```

## Two-Phase Teaching Flow

### Phase 1: Project Creation (Onboard)

The extension connects to `WS /ws/teaching/onboard?token=<JWT>`. This is a free-form conversational WebSocket where the student describes a project idea and the AI architect:

1. Asks clarifying questions (multi-turn conversation)
2. Calls server-side tools to persist the project structure:
   - `create_project(title, description)` → writes to `ai_engine.projects`
   - `create_section(name, description, order_index)` → writes to `ai_engine.sections`
   - `create_task(section_id, instructions, difficulty, order_index)` → writes to `ai_engine.tasks`
   - `finalize_project()` → sets `status = "in_progress"`, returns full project with sections/tasks
3. Sends a `project_created` event to the webview with the complete structure

**Message protocol:**

```
Client → Server:  { "type": "message", "content": "I want to build a React dashboard..." }
Server → Client:  { "type": "token", "content": "That sounds" }
                  { "type": "token", "content": " interesting! What" }
                  { "type": "token", "content": " features..." }
                  { "type": "info", "content": "Project created: My Dashboard" }
                  { "type": "info", "content": "Section added: Project Setup" }
                  { "type": "project_created", "project": { "id": "...", "title": "...", "sections": [...] } }
                  { "type": "done", "content": "..." }
```

### Phase 2: Teaching Session

After project creation, the student picks a task and clicks **Start**. The extension connects to `WS /ws/teaching/session?token=<JWT>`:

1. Sends `register_tools` with 11 tool schemas (file inspection, code annotation, terminal commands)
2. The teacher model explains the task concept
3. The teacher calls extension tools to inspect the student's code
4. Extension executes the tool and sends back `tool_result`
5. Multi-round loop (max 5) — teacher reads code, explains, suggests changes
6. Server-side `generate_code_example` tool calls the codegen model for examples

**Message protocol:**

```
Client → Server:  { "type": "register_tools", "tools": [...], "task_id": "task-abc", "student_skill_level": "none" }
Server → Client:  { "type": "token", "content": "Let's start" }
                  { "type": "token", "content": " by understanding" }
                  { "type": "tool_call", "tool_call_id": "1", "name": "get_workspace_files", "arguments": {} }
Client → Server:  { "type": "tool_result", "tool_call_id": "1", "result": "{ \"files\": [...] }" }
Server → Client:  { "type": "token", "content": "I see your" }
                  { "type": "code_example", "language": "typescript", "code": "function..." }
                  { "type": "done" }
```

## REST Endpoints

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| POST | `/teaching/dev-token` | None | Generate a 24h JWT for development |
| GET | `/teaching/projects` | JWT Bearer | List student's projects with section counts |
| GET | `/teaching/tasks?project_id=X` | JWT Bearer | List tasks with per-student progress (passed/attempts) |
| POST | `/teaching/session` | JWT Bearer | Start a teaching session (SSE streaming) |

## Token Flow

```
1. POST /teaching/dev-token  { "user_id": "test-user-1" }
       │
2. Response: { "access_token": "eyJhbGciOi..." }
       │
3. VS Code → Ctrl+Shift+P → "Craftd: Set Dev Token" or webview paste
       │
4. Stored in VS Code context.globalState (key: craftd.accessToken)
       │
5. All API calls attach: Authorization: Bearer eyJhbGciOi...
       │
6. FastAPI dependencies.py → jwt.decode(payload, JWT_ACCESS_SECRET, HS256)
       │
7. user["user_id"] = payload.sub → scoped to student's own data
```

## What's Currently Broken in VS Code

### 1. Node.js Inspector Bug (Critical)

When running under F5 (debug mode), the Node.js inspector crashes:

```
TypeError: Missing dataLength in event
  at broadcastToFrontend (node:inspector:212:3)
```

**Impact:** This crashes the inspector process that handles webview ↔ extension `postMessage` communication. The webview appears frozen — it never receives auth state messages, never shows "Ready" after token save, and never streams AI responses.

**Workaround:** Run the extension without the debugger. Options:
- Use `code --extensionDevelopmentPath=.` (not supported in `code` CLI)
- Package as `.vsix` and install via Extensions panel
- Future: Use VS Code's built-in "Run" mode (Ctrl+F5) instead of "Debug" mode (F5)

### 2. Workspace Directory Issue

When F5 is pressed from the parent `craftd-ai-engine/` folder, VS Code scans ALL subdirectories for `package.json` files and tries to load each as an extension. `craftd.app/package.json` (NestJS backend) lacks the `engines` field, causing:

```
Failed loading extension 'craftd.app' — property `engines` is mandatory
```

**Workaround:** The parent `.vscode/launch.json` now explicitly points to `${workspaceFolder}/craftd.vscode`. Alternatively, open only the `craftd.vscode` folder as the workspace.

### 3. Token Storage: Secret Storage vs Global State

`context.secrets` (Windows Credential Manager) can fail in the Extension Development Host on Windows. This prevents storing JWT tokens after login.

**Fix applied:** All token storage now uses `context.globalState` (plain JSON on disk) bypassing the OS keychain entirely. This is less secure but reliable in dev. Production should use `context.secrets` with a globalState fallback.

### 4. WebSocket Global Availability

The extension uses the Node.js native `WebSocket` global (available in Node.js 18+). The user installed the `ws` npm package thinking it was required — it is not. The native `WebSocket` constructor is used throughout `wsClient.ts`. Installing `ws` has no effect.

### 5. Activation Events

The extension activates only on specific triggers (frontend workspace patterns, commands, URI handler). If no frontend workspace is open when the Extension Development Host starts, the extension may not activate until a view is expanded or a command is run.

**Workaround:** VS Code >= 1.74 auto-activates for declared views (`onView:craftd-extension.tutorView`). Expanding the Tutor tab in the Craftd sidebar triggers activation.

## How to Run Successfully

1. Open only `craftd.vscode/` as workspace (not the parent)
2. Run `npm run compile` to build `dist/extension.js`
3. Press **F5** — this launches the Extension Development Host
4. Expand the Craftd sidebar → Tutor tab
5. Paste dev token from `POST http://localhost:8000/teaching/dev-token`
6. Click **Save** — token stores in globalState
7. Status should show "Ready. Describe your project idea below."
8. Type a message → streams AI response from DeepSeek

If the webview still doesn't respond after F5, the inspector bug is active. Try restarting VS Code or using a different Node.js version (20.18+ or 22.x where the bug is fixed).

## Files Reference

| File | Role |
|------|------|
| `src/auth/auth-manager.ts` | Token CRUD via globalState, dev token storage |
| `src/auth/api-client.ts` | HTTP client with Bearer token auto-attach and refresh-on-401 |
| `src/webview/provider.ts` | ChatViewProvider — bridges webview messages to auth/WS layers |
| `src/webview/html.ts` | Self-contained webview UI with always-visible debug log |
| `src/wsClient.ts` | OnboardWsClient (project creation) + TutorWebSocketClient (teaching) |
| `src/toolSchemas.ts` | 11 OpenAI-format tool definitions for the teacher model |
| `src/extension.ts` | Activation, command registration, error handling |
| `../../backend-server/app/api/routes/teaching_ws.py` | WebSocket endpoints |
| `../../backend-server/app/services/teaching.py` | Teaching loop + project creation service |
| `../../backend-server/app/api/dependencies.py` | JWT authentication middleware |
| `../../backend-server/app/core/prompts/roles.py` | AI teacher + architect system prompts |
