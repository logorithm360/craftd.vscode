# Auth Update — Zero-Dev-Token Reconnect System

## Overview

This update eliminates the manual dev-token entry requirement. The extension now auto-identifies users via device fingerprint, auto-exchanges NestJS JWT tokens for FastAPI 24h tokens, and silently refreshes expired tokens without any user interaction.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                     TOKEN FLOW                                      │
│                                                                      │
│  NestJS (port 3001)              FastAPI (port 8000)                │
│  ┌────────────────────┐         ┌─────────────────────────────┐    │
│  │ /auth/vscode/exchange│        │ /teaching/auth/nestjs-exchange│   │
│  │   → NestJS JWT (15m)│───────→│   → FastAPI JWT (24h)        │    │
│  │ /auth/vscode/identify│        └─────────────────────────────┘    │
│  │   → Find user by     │                                           │
│  │     machineId        │         ┌─────────────────────────────┐   │
│  │ /auth/vscode/refresh │         │ /teaching/projects          │   │
│  │   → Rotate tokens    │         │ /teaching/tasks             │   │
│  └────────────────────┘         │ WS /ws/teaching/session      │   │
│                                  └─────────────────────────────┘   │
│                                                                      │
│  EXTENSION STORAGE                                                  │
│  ┌────────────────────────────────────────────────────────────┐    │
│  │ craftd.accessToken    → NestJS JWT (for identify/refresh)   │    │
│  │ craftd.refreshToken   → NestJS refresh token                │    │
│  │ craftd.fastapiToken   → FastAPI JWT (for teaching API)      │    │
│  │ craftd.user           → User profile                        │    │
│  └────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────┘
```

## What Changed

### Backend — NestJS (`craftd.app/`)

| File | Change |
|------|--------|
| `drizzle/schema.ts` | Added `machine_id TEXT` column to devices table |
| `exchange.dto.ts` | Added `machineId?: string` field |
| `extension-auth.service.ts` | `exchangeCode` stores `machineId`. New `identifyByMachineId()`. |
| `extension-auth.controller.ts` | Passes `machineId`. New `POST /auth/vscode/identify`. |
| `devices.service.ts` | New `findByMachineId()`, `associateDevice()` methods. |
| `devices.controller.ts` | New `POST /devices/associate` endpoint. |
| `migrations/0004_add_machine_id.sql` | Migration for `machine_id` column. |

**New endpoints:**

| Endpoint | Auth | Purpose |
|----------|------|---------|
| `POST /auth/vscode/identify` | Public | Returns user if device matched by machineId |
| `POST /devices/associate` | JWT | Links device fingerprint to current user |

### Backend — FastAPI (`backend-server/`)

| File | Change |
|------|--------|
| `teaching.py` | New `POST /teaching/auth/nestjs-exchange` — exchanges NestJS JWT for 24h FastAPI JWT |
| `teaching_memory.py` | Extracted from teaching.py. `load_conversation`, `save_conversation`, `clear_conversation`. |
| `teaching.py` | Removed old memory code, imports from teaching_memory. |
| `teaching_ws.py` | Loads conversation history on connect. Loads full project state (sections + tasks). `/clear` command. |
| `models/user.py` | New `StudentProfile` model for interview phase. |
| `models/project.py` | Added `curriculum` JSONB for denormalized project blueprint. |
| `roles.py` | `UNIFIED_TUTOR_ROLE` replaces `TEACHER_ROLE` + `ARCHITECT_ROLE`. Phase-aware. |
| `teaching_memory.py` | Conversation persistence — Redis + 24h TTL. |

**New endpoint:**

| Endpoint | Auth | Purpose |
|----------|------|---------|
| `POST /teaching/auth/nestjs-exchange` | Public (NestJS token is auth) | Re-issues NestJS JWT as 24h FastAPI JWT |

### Extension (`craftd.vscode/`)

| File | Change |
|------|--------|
| `auth-manager.ts` | Token separation: `getFastApiToken()`, `setFastApiToken()`, `clearFastApiToken()`. `exchangeNestjsToken()` now completes before auth state is surfaced to the rest of the extension. `getMachineId()`. `identifiedUser`. |
| `api-client.ts` | `identify(machineId)`, `associateDevice(machineId)`, `postPublic()` for public endpoints. |
| `extension.ts` | Removed startup "Set Dev Token?" popup. Auto-identify on activation. `ensureFastApiToken()` bootstraps the FastAPI token when only the NestJS token exists. `autoReconnect()` now runs only after the teaching token is ready. |
| `project-html.ts` | Tabbed Project webview: Projects / Settings / Tools. Login/Register CTAs when not identified. Reconnect button when identified. |
| `project-panel.ts` | `ProjectPanelProvider` handles all messages. `postProjects()` for auto-reconnect. |
| `package.json` | `projectView` type: tree → webview. |

### Frontend (`craftd.frontend/`)

| File | Change |
|------|--------|
| `lib/api/auth.ts` | New `vscodeCallback(state)` — `POST /auth/vscode/callback` |
| `hooks/use-auth.tsx` | Exports `vscodeCallback` from context |
| `app/(auth)/login/page.tsx` | Detects `vscode_state` from URL. Calls callback after login → redirects to `vscode://` deep link. |
| `app/(auth)/register/page.tsx` | Same VS Code login bridge for new accounts. |
| `next.config.ts` | Turbopack resolveAlias for tailwindcss. |

## Token Policy

| Token | TTL | Storage | Reader |
|-------|-----|---------|--------|
| NestJS access | 15 min | `craftd.accessToken` (globalState) | `apiClient` → NestJS endpoints |
| NestJS refresh | 30 days | `craftd.refreshToken` (globalState) | `apiClient.tryRefreshToken` |
| FastAPI access | 24 hours | `craftd.fastapiToken` (globalState) | `teachingApiClient` → FastAPI endpoints |

## Startup Flow

```
Extension opens
      │
      ├── 1. collect machineId (vscode.env.machineId)
      │       └── POST /auth/vscode/identify → found? → yes/no
      │
      ├── 2. check stored tokens
      │       │
      │    ┌──┴──────────────┐
      │    │ FastAPI token    │
      │    │ exists?          │
      │    └──┬──────────────┘
      │     YES                NO
      │      │                  │
      │      ▼                  ▼
      │  ensureFastApiToken()   Show login CTAs
      │  (if only NestJS         in Project tab
      │   access token exists)   
      │      │                  │
      │      ▼                  ▼
      │  tryAssociateDevice()   User clicks Login
      │  autoReconnect()         → OAuth PKCE flow
      │      │                  → onDidChangeAuthState
      │      ▼                  │
      │  /teaching/projects     ┌─────┴─────────────────┐
      │  fetch only after       │ tryAssociateDevice()  │
      │  FastAPI token is       │ exchangeNestjsToken() │ ← NEW
      │  ready                  │ autoReconnect()       │
      │                          └───────────────────────┘
      │
      └── 3. Projects appear. System ready.
```

Notes:
- The extension now waits for `exchangeNestjsToken()` to finish before broadcasting auth success to the rest of the startup flow.
- `ensureFastApiToken()` is used as a bootstrap step on activation and on auth-state changes when only the NestJS token is present.
- `autoReconnect()` only fetches `/teaching/projects` after the FastAPI teaching token is available.

## Silent Refresh Flow

```
FastAPI call returns 401
      │
      ▼
ApiClient detects 401 → tryRefreshToken()
      │
      ├── POST /auth/vscode/refresh (NestJS)
      │       │
      │   ┌───┴───┐
      │   │ Works  │
      │   └───┬───┘
      │    YES       NO
      │     │         │
      │     │    Clear tokens
      │     │    Show login CTA
      │     │         │
      │     ▼
      │  New NestJS access token stored
      │     │
      │     ▼
      │  exchangeNestjsToken()
      │  → POST /teaching/auth/nestjs-exchange
      │  → New 24h FastAPI JWT stored
      │     │
      │     ▼
      │  Retry original request
```

## Testing

### NestJS — Bruno test suite
```
craftd.app/tests/bruno/
├── 01-register.bru    Create user
├── 02-login.bru       Login
├── 03-identify.bru    Device lookup
├── 04-associate.bru   Link device
├── 05-refresh.bru     Token rotation
└── 06-logout.bru      Invalidate session
```

### FastAPI — Swagger UI
```
http://localhost:8000/docs
```

### Migration
```sql
-- Run in Supabase SQL Editor
ALTER TABLE devices ADD COLUMN IF NOT EXISTS machine_id VARCHAR(256);
CREATE INDEX IF NOT EXISTS idx_devices_machine_id ON devices(machine_id);
ALTER TABLE ai_engine.projects ADD COLUMN IF NOT EXISTS curriculum JSONB;
```
