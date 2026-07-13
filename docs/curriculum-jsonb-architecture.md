# `projects.curriculum` — Denormalized Project Blueprint

## Problem

Before this change, a project's structure was spread across three normalized tables:

```
projects ──< sections ──< tasks
```

Loading a project for resume required **3 queries** (project → sections → tasks), with each task row fetched individually. As tasks grew, so did query count. The data was scattered though well-connected.

## Solution

A single `curriculum` JSONB column on `projects` that stores the complete nested structure:

```json
{
  "sections": [
    {
      "id": "sec-abc123",
      "name": "Project Setup",
      "description": "Initialize the Vite project...",
      "order_index": 0,
      "tasks": [
        {
          "id": "task-def456",
          "instructions": "Install dependencies",
          "difficulty": 0.3,
          "order_index": 0,
          "status": "ready"
        }
      ]
    }
  ]
}
```

**One row, one read, no JOINs.**

## Architecture

```
┌──────────────────────────────────────────────────────┐
│  AI calls create_section / create_task               │
│        │                                              │
│        ▼                                              │
│  stream_unified_session                               │
│  ├── writes to sections/tasks tables (normalized)     │
│  └── appends to in_memory_curriculum (denormalized)   │
│        │                                              │
│        ▼  (on finalize_project)                       │
│  writes in_memory_curriculum → projects.curriculum    │
│        │                                              │
│        ▼                                              │
│  ┌─────────────────────────────────────────────┐     │
│  │  projects.curriculum (JSONB)                 │     │
│  │  One read for resume/teaching                │     │
│  └─────────────────────────────────────────────┘     │
│        │                                              │
│        ▼                                              │
│  ┌─────────────────────────────────────────────┐     │
│  │  sections / tasks tables (normalized)        │     │
│  │  NestJS queries for dashboard/progress       │     │
│  │  Attempt tracking via task_id FK             │     │
│  └─────────────────────────────────────────────┘     │
└──────────────────────────────────────────────────────┘
```

### Two-tier storage

| Tier | What | Used by |
|------|------|---------|
| `projects.curriculum` (JSONB) | Full project structure — sections + tasks | FastAPI: resume, teaching sessions |
| `sections` / `tasks` (normalized) | Individual rows per section/task | NestJS: filtering, sorting, progress |

**NestJS is completely unaffected.** It queries the normalized tables as before:
```sql
SELECT s.name, t.instructions, t.difficulty, t.status
FROM sections s JOIN tasks t ON t.section_id = s.id
WHERE s.project_id = $1
ORDER BY s.order_index, t.order_index
```

### Memory-first design

The curriculum is built **in memory** during tool calls and written to DB only once on `finalize_project`:

```python
# During create_section:
in_memory_curriculum["sections"].append({...})

# During create_task:
section["tasks"].append({...})

# On finalize_project:
project.curriculum = in_memory_curriculum  # one UPDATE
await db.commit()
```

Zero extra DB writes per tool call — the in-memory dict accumulates, then flushes once.

### Resume flow

```python
if proj.curriculum and proj.curriculum.get("sections"):
    # New path: read curriculum JSONB directly (1 query)
    sections = proj.curriculum["sections"]
    # Cross-reference task statuses from tasks table
    for s in sections:
        for t in s["tasks"]:
            t["status"] = (await db.execute(select(Task.status)...))
else:
    # Backward compat: build from sections + tasks tables (3 queries)
    sections = [query_sections_and_tasks()]
```

## When each path is used

| Scenario | Path | Queries |
|----------|------|---------|
| New project (after rebuild) | Curriculum JSONB | 1 |
| Old project (before this change) | JOIN fallback | 3 |
| NestJS dashboard | Normalized tables | 1+ |

## Benefits

| Metric | Before | After |
|--------|--------|-------|
| `finalize_project` queries | 1 UPDATE + 1 SELECT per section + 1 SELECT per task group | 1 UPDATE |
| Resume queries (new projects) | 3 | 1 + 1 per task status check |
| NestJS compatibility | — | Unchanged |
| Data recovery | — | Reconstruct from sections/tasks if JSONB lost |

## Migration

```sql
ALTER TABLE ai_engine.projects ADD COLUMN IF NOT EXISTS curriculum JSONB;
```

No NOT NULL constraint — existing projects get NULL and fall back to the JOIN approach on resume. New projects initialize with `curriculum = {"sections": []}` in `_create_project`.

## Relevant files

| File | Role |
|------|------|
| `app/models/project.py:30` | `curriculum: Mapped[dict | None]` column definition |
| `app/services/teaching.py:923` | `_create_project` initializes curriculum |
| `app/services/teaching.py:1164` | `in_memory_curriculum` declaration |
| `app/services/teaching.py:1227-1242` | `create_section` appends to in-memory curriculum |
| `app/services/teaching.py:1245-1270` | `create_task` appends to matching section |
| `app/services/teaching.py:1277-1304` | `finalize_project` writes curriculum to DB |
| `app/api/routes/teaching_ws.py:138-175` | Resume: prefer curriculum JSONB, fall back to JOINs |
| `scripts/migrate_curriculum.sql` | Migration to add the column |
