# Phase 5 — Step 0: Repository Cleanup Execution Plan

## Context

The rihlaah-platform root is heavily cluttered with 191 SQL files and 139 markdown files that accumulated during development. Phase 5 (architecture refactor) requires a clean root before migrating source files to `src/`. This document covers Step 0 (pre-5A cleanup) + the `src/` directory skeleton (5A.1) per `docs/phase-5-refactor.md`. Backend changes are a minor touch on the rihlaah-backend repo.

---

## Branch

```
refactor/phase-5-cleanup   ← platform work
refactor/phase-5-backend   ← backend work
```

---

## Step 0 — Repository Cleanup

### 0.1 Delete tsconfig.tsbuildinfo

```bash
rm tsconfig.tsbuildinfo
```

> Already gitignored via `*.tsbuildinfo` — no `.gitignore` change needed.

**Commit:** `chore: delete tsconfig.tsbuildinfo build artifact`

---

### 0.2 Move 191 SQL files

```bash
mkdir -p sql/migrations sql/debug sql/fixes
```

**Categorization rules:**

| Pattern                                                                                                                                                                                                                                                                                                                                                        | Target            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| `add-*.sql`, `create-*.sql`, `extend-*.sql`, `migration-*.sql`, `setup-*.sql`, `database-schema.sql`, `database_dump.sql`, `backup_*.sql`, `supabase-backup-*.sql`, `subscription-schema.sql`, `guides-schema.sql`, `implement-*.sql`, `sync-*.sql`, `enable-*.sql`, `update-*.sql`, `make-*.sql`, `disable-rls-temporarily.sql`                               | `sql/migrations/` |
| `debug-*.sql`, `DEBUG_*.sql`, `analyze-*.sql`, `check-*.sql`, `find-*.sql`, `verify-*.sql`, `VALIDATIE_*.sql`, `stap-4-6-verificatie-queries.sql`, `list-*.sql`, `test-*.sql`, `EXPORT_*.sql`, `fase-*-analyze*.sql`, `fase-*-find*.sql`                                                                                                                       | `sql/debug/`      |
| `fix-*.sql`, `fix_*.sql`, `cleanup-*.sql`, `delete-*.sql`, `drop-*.sql`, `remove-*.sql`, `reset-*.sql`, `recover-*.sql`, `recreate-*.sql`, `restore-*.sql`, `force_recreate*.sql`, `step-by-step-fix.sql`, `complete-database-fix.sql`, `quick-fix-*.sql`, `fase-c-drop*.sql`, `fase-c-migrate*.sql`, `fase-c-restore*.sql`, `fase-d-fix*.sql`, `fase-e-*.sql` | `sql/fixes/`      |

**Commit:** `chore: move sql files to sql/ directory`

---

### 0.3 Move root markdown files

Keep at root: `CLAUDE.md`, `README.md`

```bash
mkdir -p docs/analysis
```

| Pattern                                                                                                                                                                                                                                                                                           | Target           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| `ANALYSE-*.md`, `ANALYSE_*.md`, `ANALYSIS_*.md`, `ARCHITECTURE_ANALYSIS.md`, `AUTH_FLOW_AUDIT.md`, `AUTHENTICATION_MIDDLEWARE_ANALYSIS.md`, `BUG_ANALYSIS.md`, `DEBUG_ANALYSIS.md`, `OCCUPANCY-EXTRACTIE-ANALYSE.md`, `VOLLEDIGE-ANALYSE-KAMERINDELING.md`, `TECHNISCHE-ANALYSE-KAMERINDELING.md` | `docs/analysis/` |
| All remaining `.md` files (implementation guides, testplans, summaries, overviews)                                                                                                                                                                                                                | `docs/`          |

**Commit:** `chore: move analysis docs to docs/analysis/`
**Commit:** `chore: move implementation guides to docs/`

---

### 0.4 Reorganize public/ (per §0.4 of phase-5-refactor.md)

```bash
mkdir -p public/icons public/illustrations public/logos public/travel public/templates
```

| Files                                                                                                                                                                                                                                                                                                                                                                                              | Target                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| `Arrow_icon.png`, `Calendar_icon.png`, `Copy_icon.png`, `Edit_icon.png`, `Guide_icon.png`, `Location_icon.png`, `Plus_icon.png`, `Trash_icon.png`, `ideal_icon.png`, `mastercard_icon.png`, `visa_icon.png`, `bancontact_logo.png`, `*_icon_analytics.png`, `Pilgrims_icon.png`, `documentation_icon.png`, `finance_icon.png`, `operations_icon.png`, `contant_icon.png`, `cash_*.png`, `cc_*.png` | `public/icons/`         |
| `404-PageNotFound.png`, `payment_failed_icon.png`, `systemerror_icon.png`                                                                                                                                                                                                                                                                                                                          | `public/illustrations/` |
| `Rihlah logo_met ondertitel_v4.png`, `r-logo.png`                                                                                                                                                                                                                                                                                                                                                  | `public/logos/`         |
| `bus.png`, `trein.png`, `umrah.png`, `heenvlucht.png`, `terugvlucht.png`, `verblijf.png`                                                                                                                                                                                                                                                                                                           | `public/travel/`        |
| `pelgrims-import-template.xlsx`                                                                                                                                                                                                                                                                                                                                                                    | `public/templates/`     |

**Commit:** `chore: reorganize public/ assets into subdirectories`

---

### 0.5 Move JavaScript / Shell scripts to scripts/

```bash
# git mv each file to scripts/
```

Files: `debug-import-process.js`, `delete-all-groups.js`, `delete-orphaned-auth-users.js`, `delete-pilgrims-auth-users.js`, `delete-pilgrims-by-trip.js`, `delete-pilgrims-by-trip-safe.js`, `delete-specific-auth-users.js`, `delete-specific-user-by-id.js`, `delete-specific-user.js`, `execute-sql-script.js`, `remove-pilgrims-from-trip.js`, `folderStructure.mjs`, `create_database_dump.sh`, `test-edge-function.sh`, `verify-backup.sh`

> `middleware.ts` stays at root — Next.js middleware entry point (moves to `src/` in 5A).

**Commit:** `chore: move utility scripts to scripts/`

---

### 0.6 Delete build artifacts and move xlsx

| File                                        | Action                               |
| ------------------------------------------- | ------------------------------------ |
| `API-Routes-Overview.xlsx`                  | `git mv` → `docs/`                   |
| `build-output.log`                          | delete (add `*.log` to `.gitignore`) |
| `VOLLEDIGE-ANALYSE-KAMERINDEL.textClipping` | delete (macOS artifact)              |
| `projectStructure.cache.json`               | delete (gitignored cache)            |

**Commit:** `chore: delete build artifacts and move xlsx to docs/`

---

## Step 1 — Create src/ Directory Skeleton (5A.1)

```bash
mkdir -p \
  src/app \
  src/components/booking \
  src/components/ui \
  src/components/public \
  src/components/pilgrim \
  src/emails \
  src/hooks \
  src/lib/actions/organizer \
  src/lib/auth \
  src/lib/constants \
  src/lib/email \
  src/lib/helpers \
  src/lib/repositories \
  src/lib/services/alerts \
  src/lib/services/auth \
  src/lib/services/booking \
  src/lib/services/branding \
  src/lib/services/discount/discount-validators \
  src/lib/services/document \
  src/lib/services/finance \
  src/lib/services/flight \
  src/lib/services/guide \
  src/lib/services/invoice \
  src/lib/services/payment \
  src/lib/services/pilgrim \
  src/lib/services/room \
  src/lib/services/subscription \
  src/lib/services/trip \
  src/lib/services/user \
  src/lib/storage \
  src/lib/supabase \
  src/lib/types \
  src/lib/utils \
  src/lib/validations
```

Add `.keep` files to each directory for git tracking.

**Commit:** `chore: scaffold src/ directory skeleton for phase-5 migration`

---

## Step 2 — Backend (rihlaah-backend)

Branch: `refactor/phase-5-backend`

> rihlaah-backend contains only `supabase/` and `docs/`. Add `docs/phase-5-notes.md` to document sync with platform phase-5 cleanup.

**Commit:** `docs: add phase-5 sync notes`

---

## Verification

```bash
pnpm build    # must pass — no source imports changed
pnpm lint     # must pass
git status    # working tree clean
```
