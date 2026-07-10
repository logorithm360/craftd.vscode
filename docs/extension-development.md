# Extension Development — Craftd AI Teaching Engine (VS Code)

## Overview

The Craftd VS Code extension is the student-facing client for the AI-powered frontend coding tutor. It provides:

- OAuth authentication (PKCE flow) against the NestJS backend
- A sidebar webview for browsing projects, selecting tasks, and chatting with the AI tutor
- A WebSocket connection to the FastAPI AI engine for real-time streaming teaching sessions
- **11 VS Code tool executors** that the AI teacher can call to inspect code, show diagnostics, navigate files, and annotate the editor

---

## Architecture

```
┌────────────────────────────────────────────────────────────┐
│  VS Code Extension (craftd-extension)                       │
│                                                            │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐ │
│  │ Auth System  │  │ Webview UI   │  │ Tool Executors   │ │
│  │              │  │              │  │                  │ │
│  │ AuthManager  │  │ Tutor Panel  │  │ read_file        │ │
│  │ ApiClient    │  │ Project View │  │ get_diagnostics  │ │
│  │ Token Store  │  │ Task Cards   │  │ search_in_files  │ │
│  │ URI Handler  │  │ Chat Bubbles │  │ insert_text      │ │
│  └──────┬───────┘  └──────┬───────┘  │ show_message     │ │
│         │                 │           │ open_file        │ │
│    JWT  │           postMessage       │ run_command      │ │
│         │                 │           │ explain_code     │ │
│         │                 │           │ generate_code    │ │
│         │                 │           └────────┬─────────┘ │
│         │                 │                    │           │
└─────────┼─────────────────┼────────────────────┼───────────┘
          │                 │                    │
          ▼                 ▼                    ▼
   ┌──────────────┐  ┌──────────────┐   ┌──────────────────┐
   │ NestJS       │  │ FastAPI      │   │ VS Code APIs     │
   │ (port 3001)  │  │ (port 8000)  │   │ (workspace,      │
   │ OAuth login  │  │ Teaching     │   │  editor, terminal)│
   │ Token refresh│  │ Projects     │   └──────────────────┘
   │ User profile │  │ Tasks        │
   └──────────────┘  │ Sessions     │
                     │ WebSocket    │
                     └──────────────┘
```

---

## Phase 0: Foundation (Pre-existing)

The extension scaffold existed before the AI engine work began.

### Files

| File | Purpose |
|------|---------|
| `src/extension.ts` | Activation entrypoint, registers commands and tree view |
| `src/auth/auth-manager.ts` | AuthManager singleton: PKCE OAuth flow, token CRUD, login/logout |
| `src/auth/api-client.ts` | ApiClient: HTTP wrapper with JWT auto-attach and refresh-on-401 |
| `package.json` | Extension manifest: activation events, view containers, commands |
| `esbuild.js` | Bundler configuration |
| `media/craftd-activity.svg` | Activity bar icon |

### Capabilities

**Authentication flow (PKCE + OAuth):**

```
Extension                  Browser                    NestJS (3001)
   │                          │                          │
   │  1. Generate PKCE       │                          │
   │     verifier + challenge │                          │
   │                          │                          │
   │  2. Open browser ──────→│                          │
   │     /auth/vscode?         │                          │
   │     code_challenge=...    │                          │
   │                          │  3. User logs in ───────→│
   │                          │                          │
   │                          │  4. Redirect ←───────────│
   │                          │     vscode://...?code=xxx │
   │                          │                          │
   │  5. URI handler catches  │                          │
   │     the deep link        │                          │
   │                          │                          │
   │  6. POST /auth/vscode/exchange ────────────────────→│
   │     code + code_verifier                             │
   │                          │                          │
   │  7. JWT tokens ←────────────────────────────────────│
   │     stored in OS keychain                            │
```

**Tree View ("Project" in sidebar):**
- Shows "Login to Craftd" when unauthenticated
- Shows "Logged in as <user>", "Scan Workspace", "Logout" when authenticated

**Frontend workspace detection:**
- Checks `package.json` for React, Vue, Svelte, Angular, Next.js, Vite, etc.
- Checks for config files (`vite.config.ts`, `next.config.js`, etc.)
- Checks for frontend source file patterns (`*.jsx`, `*.tsx`, `*.vue`)

**ApiClient features:**
- Automatic Bearer token attachment to all requests
- Silent token refresh on 401 (mutex-protected to prevent race conditions)
- Token exchange endpoint (`POST /auth/vscode/exchange`)
- Refresh token rotation

---

## Phase 1: Tutor Webview & WebSocket Integration

Built on top of the scaffold without modifying the existing auth system.

### New Files

| File | Lines | Purpose |
|------|-------|---------|
| `src/toolSchemas.ts` | ~200 | 11 tool definitions in OpenAI function-calling format |
| `src/webview/html.ts` | ~500 | Self-contained HTML/CSS/JS for the tutor sidebar panel |
| `src/webview/provider.ts` | ~170 | ChatViewProvider: webview lifecycle, API calls, WS creation |
| `src/wsClient.ts` | ~470 | WebSocket client: connect, tool executors, message routing |

### Modified Files

| File | Change |
|------|--------|
| `src/extension.ts` | Added `teachingApiBaseUrl`, `Craftd: Set Dev Token` command, webview provider registration |
| `src/auth/auth-manager.ts` | Added `teachingApiClient` (second ApiClient for FastAPI) and `setDevToken()` method |
| `package.json` | Added `tutorView` webview, `startTutor`, `openTutor`, `setDevToken` commands |

### Webview UI Design

The webview is a self-contained HTML page with two states:

**Welcome state (shown when disconnected):**

```
┌─────────────────────────┐
│  PROJECT                │
│  [Select a project ▾]   │
│                         │
│  TASK                   │
│  ┌─────────────────────┐│
│  │ Task 1 Title        ││
│  │ beginner | React    ││
│  │ ✓ passed (2 att.)  ││
│  └─────────────────────┘│
│  ┌─────────────────────┐│
│  │ Task 2 Title        ││
│  │ familiar | TypeScr. ││
│  └─────────────────────┘│
│                         │
│  [Connect & Start]      │
└─────────────────────────┘
```

**Chat state (shown when connected):**

```
┌─────────────────────────┐
│  Craftd Tutor    [Back] │
│  Task: React Basics     │
├─────────────────────────┤
│                         │
│  ┌─────────────────────┐│
│  │ Let's start by un-  ││
│  │ derstanding your    ││
│  │ current code. I'll  ││
│  │ take a look at the  ││
│  │ workspace structure ││
│  └─────────────────────┘│
│                         │
│  ┌─────────────────────┐│
│  │ 🔧 Calling: get_   ││
│  │   workspace_files   ││
│  └─────────────────────┘│
│                         │
│  ┌─────────────────────┐│
│  │ TYPESCRIPT    [Copy]││
│  │ ┌─────────────────┐ ││
│  │ │ function greet( │ ││
│  │ │   name: string  │ ││
│  │ │ ): string {     │ ││
│  │ └─────────────────┘ ││
│  └─────────────────────┘│
│                         │
│  ┌ Status: connected ──┐│
│  └──────────────────────┘│
└─────────────────────────┘
```

**Design decisions:**
- Uses VS Code CSS variables for full theme integration (colors adapt to all themes)
- Streaming tokens appear character-by-character with a blinking cursor effect
- Code examples have a language badge and a copy-to-clipboard button
- Tool calls are shown as dashed-border muted bubbles (non-intrusive)
- Info/error messages appear centered and italicized
- No framework dependencies — vanilla HTML/CSS/JS

### WebSocket Protocol

The extension sends and receives JSON messages over a WebSocket connection:

**Extension → Backend:**

```
{ type: "register_tools", tools: [...], task_id: "...", student_skill_level: "none" }
{ type: "tool_result", tool_call_id: "...", result: "..." }
```

**Backend → Extension:**

```
{ type: "token", content: "Let's start by..." }
{ type: "code_example", language: "typescript", code: "function greet..." }
{ type: "tool_call", tool_call_id: "call_1", name: "get_workspace_files", arguments: {} }
{ type: "info", content: "Session started" }
{ type: "done" }
{ type: "error", message: "Task not found" }
```

### Tool Executors

The extension implements 11 tools that the AI teacher can call. Each runs synchronously against VS Code's workspace API.

| Tool | VS Code API Used | Returns |
|------|-----------------|---------|
| `get_workspace_files` | `workspace.findFiles()` | JSON: `{ files: [...], count, truncated }` |
| `read_file` | `workspace.fs.readFile()` | JSON: `{ content, path, totalLines, startLine, endLine }` |
| `get_active_editor` | `window.activeTextEditor` | JSON: `{ filePath, language, lineCount, cursorLine, content }` |
| `get_diagnostics` | `languages.getDiagnostics()` | JSON: `{ diagnostics: { [path]: [...] } }` |
| `search_in_files` | `workspace.findFiles()` + line scan | JSON: `{ pattern, matches: [...], count, truncated }` |
| `insert_text` | `editor.edit(editBuilder.insert())` | JSON: `{ inserted: bool }` |
| `show_message` | `window.showInformationMessage()` | JSON: `{ shown: bool }` |
| `open_file` | `workspace.openTextDocument()` + `showTextDocument()` | JSON: `{ opened: path, line }` |
| `run_command` | `tasks.executeTask()` | JSON: `{ executed: bool }` |
| `explain_code_inline` | `editor.edit()` + comment prefix detection | Inserts `// Explanation` above target lines |
| `generate_code_inline` | `window.activeTextEditor` (placeholder) | JSON: `{ code, note }` |

**Safety:** `run_command` blocks destructive patterns (`rm -rf`, `sudo`, `shutdown`, `docker rm`, `git push --force`).

### Two-Client Architecture

The AuthManager now holds two `ApiClient` instances:

```
AuthManager
├── apiClient (port 3001 — NestJS)
│   ├── POST /auth/vscode/exchange   (OAuth code → JWT)
│   ├── POST /auth/vscode/refresh    (refresh token rotation)
│   └── POST /auth/vscode/logout     (invalidate session)
│
└── teachingApiClient (port 8000 — FastAPI)
    ├── GET  /teaching/projects       (browse projects)
    ├── GET  /teaching/tasks          (browse tasks with progress)
    ├── POST /teaching/session        (start teaching session)
    ├── POST /teaching/hint           (request hint)
    ├── POST /teaching/codegen        (generate code example)
    └── GET  /teaching/progress       (progress dashboard)
```

Both share the same `TokenStore` (OS keychain) and refresh logic. The split was necessary because the NestJS backend handles authentication while the FastAPI backend handles teaching.

### Dev Token Flow (Testing Without NestJS)

Since the NestJS OAuth flow isn't yet wired to populate FastAPI data, a dev mode was added for end-to-end testing:

```
1. POST /teaching/dev-token  { user_id, email, hours_valid }
       │
2. Copy returned JWT
       │
3. VS Code: Ctrl+Shift+P → "Craftd: Set Dev Token"
       │
4. Paste JWT → stored in OS keychain
       │
5. Webview loads → fetchProjects() → teachingApiClient.get()
       │
6. FastAPI decodes JWT → extracts user_id → WHERE p.student_id = user_id
       │
7. Projects render in webview dropdown
       │
8. Select project → tasks load → select task → Connect & Start
       │
9. WebSocket ws://localhost:8000/ws/teaching/session?token=<JWT>
       │
10. register_tools → streaming begins
```

---

## Configuration

```ts
// src/extension.ts
const AUTH_CONFIG = {
  webAppUrl: 'http://localhost:3001',           // NestJS (OAuth login browser redirect)
  apiBaseUrl: 'http://localhost:3001',          // NestJS (API calls: exchange, refresh, logout)
  teachingApiBaseUrl: 'http://localhost:8000',  // FastAPI (teaching endpoints + WebSocket)
  uriScheme: 'vscode',
  publisher: 'craftd',
  extensionName: 'craftd-extension',
};
```

---

## Verification

All files pass:
- **TypeScript type check:** `tsc --noEmit` — zero errors
- **ESLint:** `eslint src` — zero warnings
- **esbuild:** bundles to `dist/extension.js` (69 KB)

## Current State

| Component | Status |
|-----------|--------|
| Auth (OAuth PKCE + token storage) | Complete (from scaffold) |
| Tree view (login/logout/scan) | Complete (from scaffold) |
| Frontend workspace detection | Complete (from scaffold) |
| Tutor webview (projects, tasks, chat) | Complete (Phase 1) |
| WebSocket client + streaming | Complete (Phase 1) |
| 11 tool executors | Complete (Phase 1) |
| Dev token flow (test w/o NestJS) | Complete (Phase 1) |
| ESLint / TypeScript / esbuild | Passing |

## Next Steps

1. **End-to-end testing** — seed projects/tasks with matching `student_id`, test full dev-token flow
2. **Inline code generation** — implement `generate_code_inline` using VS Code's InlineCompletionItemProvider API
3. **Session history** — persist completed tutor sessions; show a "Resume" option in the webview
4. **Skill level detection** — auto-detect student skill level from attempt history rather than hardcoding "none"
5. **Error recovery** — reconnect logic when WebSocket drops mid-session
6. **Project CRUD** — allow students to create/rename/delete projects from the extension
