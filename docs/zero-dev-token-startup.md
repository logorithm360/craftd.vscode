# Zero-Dev-Token Auto-Resolve Startup

## Problem

The extension required a manually-pasted dev token from `POST /teaching/dev-token` to function. On every new session, a popup asked "Set Dev Token?" blocking the user. And after NestJS OAuth login, the NestJS JWT's `sub` (a UUID like `"abc-123"`) didn't match the `student_id` on existing projects (created with `"dev-user"` from the dev token), so projects appeared empty.

## Solution

Three-tier token resolution — no manual entry required:

### 1. Auto-identify on startup

Extension collects `vscode.env.machineId` → calls `POST /auth/vscode/identify` on NestJS. If the device is known and has a stored JWT, the system auto-reconnects without any user interaction.

### 2. Silent login flow

If the device is unknown or token expired, the Projects tab shows "🔑 Login to Craftd" / "📝 Create Account". After NestJS OAuth login succeeds:
1. `POST /auth/vscode/identify` (associate device)
2. `POST /teaching/auth/nestjs-exchange` — exchanges NestJS 15min token for FastAPI 24h token
3. `autoReconnect()` — loads projects from `GET /teaching/projects`
4. Projects appear automatically — no manual steps

### 3. Silent refresh on 401

When a FastAPI call returns 401:
1. `tryRefreshToken` → `POST /auth/vscode/refresh` (NestJS)
2. If refresh succeeds → `POST /teaching/auth/nestjs-exchange` (re-exchange for FastAPI)
3. Retry original request
4. If refresh fails → clear tokens → show login CTA

The user never sees a "Set Dev Token" prompt on startup.

## New endpoint: `POST /teaching/auth/nestjs-exchange`

```
Request:  { "nestjs_token": "eyJ..." }

FastAPI:
  1. Decodes against shared JWT_ACCESS_SECRET
  2. Re-issues identical payload { sub, email, role } with 24h TTL
  3. Returns new token

Response: { "access_token": "eyJ...", "user_id": "...", "email": "...", "expires_in": "24h" }
```

This is public — no FastAPI auth required because the NestJS token is the auth.

## Token lifecycle

```
NestJS login → NestJS JWT (15min, stored in globalState)
                    │
                    ▼
              POST /teaching/auth/nestjs-exchange
                    │
                    ▼
              FastAPI JWT (24h, stored in globalState)
                    │
                    ▼
              Used for all FastAPI calls
                    │
              ┌─────┴─────┐
              │ Works      │ Returns 401
              │            │
              ▼            ▼
            Happy path    NestJS refresh → re-exchange → retry
                          │
                          └─ If refresh fails → login CTA
```

## Startup flow

```
Extension opens
      │
      ├── 1. autoIdentify() — check device fingerprint
      │       └── sends identifyResult to Project webview
      │
      ├── 2. Check stored token (isAuthenticated)
      │       │
      │    ┌──┴──────────┐
      │    │ Token exists?│
      │    └──┬──────────┘
      │     YES            NO
      │      │              │
      │      ▼              ▼
      │  autoReconnect()  Show login/register CTA
      │  (load projects)  (already built)
      │      │              │
      │      │        User clicks "Login"
      │      │              │
      │      │        NestJS OAuth PKCE flow
      │      │              │
      │      │        onDidChangeAuthState fires
      │      │              │
      │      │   ┌──────────┴──────────┐
      │      │   │ exchangeNestjsToken │  ← NEW
      │      │   │ (FastAPI endpoint)  │
      │      │   └──────────┬──────────┘
      │      │              │
      │      ▼              ▼
      │  tryAssociateDevice() — link machineId to user
      │      │
      │      ▼
      │  autoReconnect() — GET /teaching/projects
      │      │
      │      ▼
      │  Projects appear in Project tab
      │
      └── 3. Ready — system fully initialized
```

## Files changed

### Backend (FastAPI)

| File | Change |
|------|--------|
| `app/api/routes/teaching.py` | New `POST /teaching/auth/nestjs-exchange` endpoint |

### Extension (VS Code)

| File | Change |
|------|--------|
| `extension.ts` | Remove startup "Set Dev Token?" popup. Add `exchangeNestjsToken()` helper. Auto-reconnect now includes token exchange step. |
| `auth-manager.ts` | Add `exchangeNestjsToken(token)` method. |

### What's removed

| What | Reason |
|------|--------|
| Startup "Set Dev Token?" warning popup | Replaced by auto-resolve flow |
| `Craftd: Set Dev Token` command | NOT removed — kept as Settings tab fallback |
| Settings tab Dev Token input | NOT removed — kept as manual fallback |

## Silent refresh on 401 (unchanged but explained)

The `ApiClient.authenticatedFetch` method in `api-client.ts` already handles this. When FastAPI returns 401:
1. `tryRefreshToken()` calls NestJS `POST /auth/vscode/refresh`
2. If refresh succeeds: new NestJS JWT stored
3. We then call `exchangeNestjsToken()` to get a new FastAPI JWT before retrying the original request

This means: if the NestJS refresh token is still valid (30 day TTL), the user never sees a login prompt across sessions — the refresh + exchange chain handles everything silently.
