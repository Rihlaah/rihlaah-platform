# American-English Refactor — Progress (Agent 1, Platform side)

**Working dir:** `agent_codebases/AGENT_1/rihlaah-platform/`
**Branch:** `refactor/standardize-american-english` (already cut, no rename commits yet).
**Status:** **Pending — backend PR not yet merged.** Do not start the platform rename until the backend PR is opened and the new schema is the source of truth.

## Why this is blocked

The platform consumes the backend Supabase schema:

- TS types are generated from the schema (or use a manual stub).
- API/RPC calls reference column names and function names.
- Some pages render value strings (`'organisator'`, `'gepland'`, `'man'`, …) that come back from the backend.

Until the schema rename ships, doing the platform rename in parallel risks two diverging snapshots that neither agent can reconcile.

## Backend status (summary)

- 3 of ~9 backend commits done on `agent_codebases/AGENT_1/rihlaah-backend` (`refactor/standardize-american-english`):
  1. naming-map docs
  2. SQL migration `supabase/migrations/20260506000001_standardize_to_american_english.sql` (3659 lines, single transaction; renames 3 Dutch tables, ~80 columns, rebuilds 14 CHECK constraints with English values, drops + recreates 35 functions and 87 RLS policies that held Dutch literals, recreates triggers).
  3. `_shared` edge function modules renamed (23 files).
- See `agent_codebases/AGENT_1/rihlaah-backend/docs/refactor/american-english-progress.md` for the full picture.

## Platform tasks (deferred until backend merges)

1. Pull latest `develop` once backend PR is in.
2. Branch off develop (the existing `refactor/standardize-american-english` may need rebasing).
3. Apply the same rename map (`agent_codebases/AGENT_1/rihlaah-backend/docs/naming-map.md`) to the platform codebase. Helper: `/tmp/rewrite_ts.py FILE...` (token-aware translator; letter-boundary regex with `_` treated as boundary).
4. Regenerate Supabase types if the project uses generated types (`supabase gen types typescript --project-id ... > src/types/database.ts`), otherwise update the manual stub.
5. Audit:
   - All Supabase client calls (`from('organisaties')`, `from('activiteiten')`, …).
   - All RPC calls (`rpc('is_organisator')`, `rpc('set_current_organisatie')`, …).
   - Page routes / nav / breadcrumbs that hard-code `'organisator'` or other Dutch values (URL paths like `/dashboard/organisator/...` are out of scope per the naming-map — keep as Dutch UI strings).
   - Type-only imports referencing renamed columns.
6. Validate: `pnpm eslint`, `pnpm prettier --check`, `pnpm type-check`, `pnpm build`, `pnpm check:folders`, `pnpm check:structure`.
7. Open PR per `.claude/rules/pr-descriptions.md`.

## Out of scope

UI Dutch labels, marketing copy, dashboard URL slugs (`/dashboard/organisator/...`), email templates.
