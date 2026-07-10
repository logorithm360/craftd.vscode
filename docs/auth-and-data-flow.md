# Auth & Data Flow — Craftd VS Code Extension to FastAPI Backend

## Architecture Overview

Three parties communicate using a single JWT issued by FastAPI or NestJS:

```
┌─────────────────┐     JWT (Bearer)      ┌──────────────────┐
│  VS Code        │ ─── GET /teaching/... ─→│  FastAPI         │
│  Extension      │                         │  (port 8000)     │
│                 │ ─── WS /ws/teaching ──→│  AI Engine       │
└────────┬────────┘                         └──────────────────┘
         │  OAuth PKCE                               │
         │  (not yet wired)                          │
         ▼                                           ▼
┌─────────────────┐                         ┌──────────────────┐
│  NestJS         │                         │  PostgreSQL       │
│  (port 3001)    │                         │  (Supabase)       │
│  Auth only      │                         │  ai_engine schema │
└─────────────────┘                         └──────────────────┘
```

The same `JWT_ACCESS_SECRET` is used by both FastAPI and NestJS so tokens are interchangeable.

---

## 1. Auth Flow (Dev Mode)

For development without NestJS, the extension uses a manually injected JWT.

### Step 1 — Generate JWT on FastAPI

```bash
POST http://localhost:8000/teaching/dev-token
Content-Type: application/json

{
  "user_id": "test-user-1",
  "email": "dev@craftd.dev",
  "hours_valid": 24
}
```

Response:
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "user_id": "test-user-1",
  "email": "dev@craftd.dev",
  "expires_in": "24 hours"
}
```

**Backend implementation:** `backend-server/app/api/routes/teaching.py:31-49`
- No auth required (this endpoint is intentionally public)
- Signs the token with `settings.JWT_ACCESS_SECRET` (from `.env`)
- Payload: `{ sub, email, role, exp, iat }`

### Step 2 — Inject JWT into Extension

```
VS Code → Ctrl+Shift+P → "Craftd: Set Dev Token"
```

User pastes the JWT. The extension stores it via `auth-manager.ts:280-292`:

```ts
async setDevToken(token: string): Promise<void> {
  await this.setTokens(token, 'dev-refresh-placeholder');
  await this.context.secrets.store(
    AuthManager.USER_KEY,
    JSON.stringify({ id: 'dev-user', email: 'dev@craftd.dev', ... }),
  );
  this._onDidChangeAuthState.fire();
}
```

**Storage:** `this.context.secrets.store()` writes to the OS credential vault:
- **Windows:** Credential Manager
- **macOS:** Keychain
- **Linux:** libsecret (gnome-keyring / kwallet)

The token is stored under key `craftd.accessToken`. The `setTokens()` method (`auth-manager.ts:354-359`) writes both `ACCESS_TOKEN_KEY` and `REFRESH_TOKEN_KEY` to extension secrets.

---

## 2. Token Retrieval & HTTP Requests

### ApiClient Architecture

The extension has **two** `ApiClient` instances in `auth-manager.ts:73-96`:

| Client | Base URL | Purpose |
|--------|----------|---------|
| `apiClient` | `http://localhost:3001` | NestJS: OAuth login, exchange, refresh, logout |
| `teachingApiClient` | `http://localhost:8000` | FastAPI: projects, tasks, sessions, progress |

Both share the same `TokenStore` implementation, so they read/write the same JWT from secret storage.

### How a Request Works

When `provider.ts` calls `this.authManager.teachingApiClient.get('/teaching/projects')`:

```
api-client.ts:191-205  fetchWithToken()
  │
  ├─ 1. Reads JWT from secret storage:
  │      const token = await this.tokenStore.getAccessToken();
  │      → returns "eyJhbGciOiJIUzI1NiIs..."
  │
  ├─ 2. Sets Authorization header:
  │      headers.set('Authorization', `Bearer ${token}`);
  │
  ├─ 3. Sends HTTP request:
  │      GET http://localhost:8000/teaching/projects
  │      Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
  │
  ├─ 4. On 401: attempts silent token refresh (POST /auth/vscode/refresh)
  │    If refresh fails: clears tokens, fires onAuthFailure
  │
  └─ 5. Returns ApiResponse<T> { ok, status, data, error }
```

**Key files:**
- `craftd.vscode/src/auth/api-client.ts:164-186` — `authenticatedFetch()` (auto-refresh on 401)
- `craftd.vscode/src/auth/api-client.ts:191-206` — `fetchWithToken()` (token attachment)
- `craftd.vscode/src/auth/api-client.ts:282-323` — `rawFetch()` (low-level `fetch` + JSON parsing)
- `craftd.vscode/src/auth/auth-manager.ts:329-350` — `setTokens()` / `clearTokens()` (secret storage)

---

## 3. Backend Authentication (FastAPI)

### JWT Decoding

Every authenticated endpoint uses `get_current_user` from `backend-server/app/api/dependencies.py:42-55`:

```python
async def get_current_user(payload = Depends(verify_jwt_optional)):
    if payload is None:
        raise HTTPException(status_code=401, detail="Authentication required")
    return {
        "user_id": payload.get("sub"),
        "email": payload.get("email"),
        "role": payload.get("role", "user"),
    }
```

The `verify_jwt_optional` dependency (`dependencies.py:23-39`):
1. Extracts `Authorization: Bearer <token>` from the request header
2. Decodes using `jwt.decode(token, settings.JWT_ACCESS_SECRET, algorithms=["HS256"])`
3. Returns the decoded payload, or raises 401 on expiry/invalid signature

### Token Payload (from dev-token)

```json
{
  "sub": "test-user-1",
  "email": "dev@craftd.dev",
  "role": "student",
  "exp": 1741545600,
  "iat": 1741459200
}
```

After decoding, the route handler receives:
```python
user = {
    "user_id": "test-user-1",   # from payload.sub
    "email": "dev@craftd.dev",  # from payload.email
    "role": "student"           # from payload.role
}
```

---

## 4. Projects Endpoint — Full Round-Trip

### Extension Side

```
webview/html.ts          provider.ts:61-87           auth-manager.ts
     │                        │                           │
     │  postMessage           │                           │
     │  {type:"getProjects"}  │                           │
     │ ─────────────────────→ │                           │
     │                        │  getAccessToken()         │
     │                        │ ─────────────────────────→│
     │                        │  "eyJhbGci..."            │
     │                        │ ←─────────────────────────│
     │                        │                           │
     │                        │  teachingApiClient        │
     │                        │  .get('/teaching/projects')│
     │                        │ ───────────→ HTTP ────────→ port 8000
     │                        │                           │
     │                        │  ←─────────── HTTP ──────── port 8000
     │                        │  {projects: [...]}        │
     │                        │                           │
     │  {type:"projects",     │                           │
     │   projects:[...]}      │                           │
     │ ←───────────────────── │                           │
     │                        │                           │
     ▼                        │                           │
  Renders <select>            │                           │
  dropdown                    │                           │
```

### Backend Side

```
teaching.py:147-157 (route)
     │
     │  user = Depends(get_current_user)
     │  → user["user_id"] = "test-user-1"
     │
     ▼
teaching.py:305-330 (service: list_projects)
     │
     │  SQL executed:
     │
     │  SELECT p.id, p.title, p.description, p.status,
     │         COUNT(s.id) AS section_count
     │  FROM ai_engine.projects p
     │  LEFT JOIN ai_engine.sections s ON s.project_id = p.id
     │  WHERE p.student_id = 'test-user-1'    ← user-scoped
     │  GROUP BY p.id
     │  ORDER BY p.created_at DESC
     │
     ▼
  Response: {"projects": [
    {
      "id": "uuid-1",
      "title": "React Fundamentals",
      "description": "Learn JSX, components, props, and state",
      "status": "active",
      "section_count": 3
    }
  ]}
```

### Webview Side

```
html.ts (handleProjectData)
     │
     ▼
  Renders <select> options:
    <option value="uuid-1">React Fundamentals (3 sections)</option>
```

When user selects a project → `loadTasks(projectId)` → fires `GET /teaching/tasks?project_id=uuid-1`.

---

## 5. Tasks Endpoint

### Service: `list_tasks()` — `teaching.py:333-382`

```sql
SELECT t.id, t.instructions, t.stage, t.difficulty, t.status, t.order_index,
       COALESCE(attempts.passed, 0) AS passed,
       COALESCE(attempts.attempts, 0) AS attempts
FROM ai_engine.tasks t
JOIN ai_engine.sections s ON t.section_id = s.id
LEFT JOIN (
    SELECT a.task_id,
           MAX(CASE WHEN a.passed = true THEN 1 ELSE 0 END) AS passed,
           COUNT(a.id) AS attempts
    FROM ai_engine.attempts a
    WHERE a.student_id = 'test-user-1'    ← per-student progress
    GROUP BY a.task_id
) attempts ON t.id = attempts.task_id
WHERE s.project_id = 'uuid-1'
  AND t.section_id IS NOT NULL
ORDER BY t.order_index
```

**Key detail:** Tasks are linked to projects via `sections` (many-to-many: a task belongs to a section, sections belong to a project). The `attempts` subquery provides per-student progress — each task shows whether the student has passed it and how many attempts they've made.

### Response Shape

```json
{
  "tasks": [
    {
      "id": "task-uuid-1",
      "instructions": "Create a Greeting component...",
      "stage": "practice",
      "difficulty": "beginner",
      "status": "ready",
      "order_index": 1,
      "passed": 0,
      "attempts": 0
    },
    {
      "id": "task-uuid-2",
      "instructions": "Add click handlers...",
      "stage": "challenge",
      "difficulty": "intermediate",
      "status": "ready",
      "order_index": 2,
      "passed": 1,
      "attempts": 3
    }
  ]
}
```

### Webview Rendering

Each task appears as a card in `html.ts`:
- Title (from `t.title`)
- Skill level badge (`t.concept?.skill_level` — not currently returned by the endpoint, shown as "none" if missing)
- Passed indicator and attempt count

---

## 6. WebSocket Teaching Session

```
wsClient.ts:30-74
     │
     │  new WebSocket("ws://localhost:8000/ws/teaching/session?token=<JWT>")
     │
     ├─ onopen → sends register_tools:
     │     {
     │       type: "register_tools",
     │       tools: [11 tool schemas],     ← from toolSchemas.ts
     │       task_id: "task-uuid-1",
     │       student_skill_level: "none"
     │     }
     │
     ├─ onmessage (loop):
     │     { type: "token", content: "..." }          → webview appendToken()
     │     { type: "code_example", language, code }   → webview addCodeBubble()
     │     { type: "tool_call", tool_call_id, name, arguments }
     │       └─→ executeTool() → runExtensionTool() → WS send tool_result
     │     { type: "info", content }                  → webview addInfoBubble()
     │     { type: "done" }                          → webview finishStreaming()
     │     { type: "error", message }                → webview error bubble
     │
     └─ onclose → webview showWelcome()
```

**Backend WS handler:** `teaching_ws.py:40-160`
1. Decodes JWT from query param: `jwt.decode(token, JWT_ACCESS_SECRET, algorithms=["HS256"])`
2. Extracts `user_id = payload.sub`
3. Waits for first message `{ type: "register_tools", tools, task_id, student_skill_level }`
4. Registers session + tools with `ToolOrchestrator`
5. Runs `stream_teaching_session_via_orchestrator()` → streams events to WS
6. Background listener task processes incoming `tool_result` messages

---

## 7. Data Ownership & User Scoping

**Every query is scoped to the authenticated user.** The JWT's `sub` field becomes `student_id`:

| Endpoint | Scoping |
|----------|---------|
| `GET /teaching/projects` | `WHERE p.student_id = user["user_id"]` |
| `GET /teaching/tasks` | Subquery: `WHERE a.student_id = user["user_id"]` |
| `POST /teaching/session` | `Attempt.student_id = user["user_id"]` |
| `POST /teaching/hint` | `Attempt.student_id = user["user_id"]` |
| `GET /teaching/progress` | `Attempt.student_id = user["user_id"]` |
| `WS /ws/teaching/session` | `payload.sub` → session_id: `ws:{user_id}:{task_id}` |

**This means:** Two students can each have their own projects. A student only sees their own progress. The dev-token `user_id` must match the `student_id` in your seed data.

---

## 8. Why "Empty Projects" Happens

The projects endpoint returns an empty list when:

1. **No projects exist** in `ai_engine.projects` at all
2. **Mismatched student_id** — the JWT's `sub` (e.g., `"test-user-1"`) doesn't match any `projects.student_id`
3. **Wrong schema** — the table is in a different PostgreSQL schema than `ai_engine`

To fix, ensure the seed data has matching IDs. Either:
- Insert a project with `student_id = 'test-user-1'`, or
- Generate the dev token with the `user_id` that matches an existing project

---

## 9. Extension File Map

```
craftd.vscode/
├── src/
│   ├── extension.ts              # Activation, command registration, config
│   ├── auth/
│   │   ├── auth-manager.ts       # Token CRUD, OAuth flow, setDevToken()
│   │   └── api-client.ts         # HTTP client with auto-refresh
│   ├── webview/
│   │   ├── provider.ts           # ChatViewProvider (webview ↔ extension bridge)
│   │   └── html.ts               # Webview UI (projects/tasks/chat)
│   ├── wsClient.ts               # WebSocket client + 11 tool executors
│   └── toolSchemas.ts            # 11 OpenAI-format tool definitions
├── package.json                  # Views, commands, activation events
└── docs/
    └── auth-and-data-flow.md     # This file
```
