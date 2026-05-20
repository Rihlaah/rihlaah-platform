# Phase 5 — Step 0: Repository Cleanup Execution Plan

## Context

The rihlaah-platform root is heavily cluttered with 191 SQL files and 139 markdown files that accumulated during development. Phase 5 (architecture refactor) requires a clean root before migrating source files to `src/`. This document covers Step 0 (pre-5A cleanup) + the `src/` directory skeleton (5A.1) per `docs/phase-5-refactor.md`. Backend changes are a minor touch on the rihlaah-backend repo.

---

## Branch

```
refactor/phase-5-structure-analysis   ← platform work  ✅ DONE
refactor/phase-5-backend-structure    ← backend work   ✅ DONE
```

---

## Step 0 — Repository Cleanup

### 0.1 Delete tsconfig.tsbuildinfo ✅

```bash
rm tsconfig.tsbuildinfo
```

> Already gitignored via `*.tsbuildinfo` — no `.gitignore` change needed.

**Commit:** `chore: delete tsconfig.tsbuildinfo build artifact`

---

### 0.2 Move SQL files ✅ — moved to rihlaah-backend

Originally planned to organize into `sql/migrations/`, `sql/debug/`, `sql/fixes/` within the platform.
**Revised:** All SQL files moved to **rihlaah-backend** — they are backend concerns, not platform concerns.

- `sql/` (201 files) → `rihlaah-backend/src/database/migrations/`, `fixes/`, `debug/`
- `migrations/` (66 files) → `rihlaah-backend/src/database/migrations/`

> These are manually-executed scripts (not Supabase-managed migrations). They live in
> `src/database/` in the backend, separate from `supabase/migrations/`.

**Commits:**

- `chore: move sql files to sql/ directory`
- `refactor: move sql/ to rihlaah-backend`
- `refactor: move migrations/ to rihlaah-backend`

---

### 0.3 Move root markdown files ✅

Keep at root: `CLAUDE.md`, `README.md`

Docs organized into subfolders:

```
docs/
├── analysis/   — ANALYSE-*.md, architecture audits, deep-dives (57 files)
├── phases/     — fase-* implementation summaries and status overviews (11 files)
├── refactor/   — phase-1 through phase-5 roadmap plans (9 files)  ← this file
├── testing/    — all testplans and regression docs (8 files)
├── features/   — feature specs, flow docs, import guides, API overview (13 files)
└── debug/      — debugging guides, policy explanations (3 files)
```

Backend infrastructure docs (31 files: Supabase setup, cron jobs, Stripe webhooks,
RLS migration guides, DB backup instructions) moved to `rihlaah-backend/docs/backend/`.

**Commits:**

- `chore: move analysis docs to docs/analysis/`
- `chore: move implementation guides to docs/`
- `refactor: move backend infrastructure docs to rihlaah-backend`
- `refactor: organize docs/ into subfolders`
- `refactor: move phase-*/refactor docs to docs/refactor/`

---

### 0.4 Reorganize public/ ✅ — subfolders scaffolded, files move in Phase 5E

```bash
mkdir -p public/icons public/illustrations public/logos public/travel public/templates
```

Subfolders created with `.gitkeep`. Files remain flat for now — they will be moved in
Phase 5E when `next/image` path references are updated alongside the asset reorganization.

| Subfolder               | Files (to move in 5E)                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `public/icons/`         | `Arrow_icon.png`, `Calendar_icon.png`, `Copy_icon.png`, `Edit_icon.png`, `Guide_icon.png`, `Location_icon.png`, `Plus_icon.png`, `Trash_icon.png`, `ideal_icon.png`, `mastercard_icon.png`, `visa_icon.png`, `bancontact_logo.png`, `*_icon_analytics.png`, `Pilgrims_icon.png`, `documentation_icon.png`, `finance_icon.png`, `operations_icon.png`, `contant_icon.png`, `cash_*.png`, `cc_*.png` |
| `public/illustrations/` | `404-PageNotFound.png`, `payment_failed_icon.png`, `systemerror_icon.png`                                                                                                                                                                                                                                                                                                                          |
| `public/logos/`         | `Rihlah logo_met ondertitel_v4.png`, `r-logo.png`                                                                                                                                                                                                                                                                                                                                                  |
| `public/travel/`        | `bus.png`, `trein.png`, `umrah.png`, `heenvlucht.png`, `terugvlucht.png`, `verblijf.png`                                                                                                                                                                                                                                                                                                           |
| `public/templates/`     | `pelgrims-import-template.xlsx`                                                                                                                                                                                                                                                                                                                                                                    |

**Commit:** `chore: scaffold public/ asset subdirectories`

---

### 0.5 Move JavaScript / Shell scripts to scripts/ ✅ — split between platform and backend

Platform tooling scripts remain in `scripts/`:

- `check-folder-limits.py`, `folderStructure.mjs`, `check-coverage.mjs`

Backend-only scripts (16 files) moved to `rihlaah-backend/scripts/`:

- Backup/dump: `create-full-backup.sh`, `create_database_dump.sh`, `verify-backup.sh`
- Edge function: `test-edge-function.sh`
- Data cleanup: all `delete-*.js`, `remove-pilgrims-from-trip.js`, `execute-sql-script.js`, `debug-import-process.js`

> `middleware.ts` stays at root — Next.js middleware entry point (moves to `src/` in 5A).

**Commits:**

- `chore: move utility scripts to scripts/`
- `refactor: move backend scripts to rihlaah-backend`

---

### 0.6 Delete build artifacts and move xlsx ✅

| File                                        | Action                                           |
| ------------------------------------------- | ------------------------------------------------ |
| `API-Routes-Overview.xlsx`                  | Moved → `docs/features/API-Routes-Overview.xlsx` |
| `build-output.log`                          | Deleted (added `*.log` to `.gitignore`)          |
| `VOLLEDIGE-ANALYSE-KAMERINDEL.textClipping` | Deleted (macOS artifact)                         |
| `projectStructure.cache.json`               | Deleted (gitignored cache)                       |

**Commit:** `chore: delete build artifacts and move xlsx to docs/`

---

## Step 1 — Create src/ Directory Skeleton (5A.1) ✅

All target directories created with `.keep` files. No source files moved yet.

```
src/
├── app/
├── components/ (booking/, ui/, public/, pilgrim/)
├── emails/
├── hooks/
└── lib/
    ├── actions/organizer/
    ├── auth/
    ├── constants/
    ├── email/
    ├── helpers/
    ├── repositories/
    ├── services/
    │   ├── alerts/, auth/, booking/, branding/
    │   ├── discount/discount-validators/
    │   ├── document/, finance/, flight/, guide/
    │   ├── invoice/, payment/, pilgrim/
    │   ├── room/, subscription/, trip/, user/
    ├── storage/
    ├── supabase/
    ├── types/
    ├── utils/
    └── validations/
```

**Commit:** `chore: scaffold src/ directory skeleton for phase-5 migration`

---

## Step 2 — Backend (rihlaah-backend) ✅

Branch: `refactor/phase-5-backend-structure`

Backend received all SQL scripts, utility scripts, and infrastructure docs from the platform.

```
rihlaah-backend/
├── src/database/
│   ├── migrations/   (137 files — sql/migrations/ + migrations/)
│   ├── fixes/        (77 files  — sql/fixes/)
│   ├── debug/        (53 files  — sql/debug/)
│   └── seeds/        (empty — reserved)
├── scripts/          (16 files — backend utility scripts)
└── docs/backend/     (31 files — infrastructure docs)
```

---

## Verification

```bash
pnpm build    # must pass — no source imports changed
pnpm lint     # must pass
git status    # working tree clean
```
