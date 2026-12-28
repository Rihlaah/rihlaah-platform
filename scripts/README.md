# Scripts Directory

Platform tooling scripts for rihlaah-platform. Database and backend utility
scripts have been moved to `rihlaah-backend/scripts/`.

## Platform Tooling Scripts

### check-folder-limits.py

Validates folder structure rules: max files per folder and naming conventions.

```bash
python3 scripts/check-folder-limits.py          # strict mode (default, exit 1 on violations)
python3 scripts/check-folder-limits.py --warn   # warning-only mode
```

Rules checked:

- Max 15 source files per folder (12 for ui/, forms/, layout/, modals/, dashboard/)
- `.tsx` component files in `components/` → PascalCase
- `.ts` utility files in `lib/` and `utils/` → kebab-case

### ../folder-structure.mjs

ESLint plugin config for `eslint-plugin-project-structure` (repo root).
Imported by `eslint.config.mjs`; `eslint.structure.config.mjs` runs it alone
via `pnpm check:structure`. Enforces naming conventions across components/,
lib/, utils/, hooks/, emails/.

### check-coverage.py

Coverage threshold gate. Used by `pnpm test:ci`.

### check-mcdc.mjs

MC/DC coverage gate for the room matcher. Used by `pnpm test:matcher`.

### route-health-sweep.mjs

Playwright script that logs in, visits each route and reports load time,
console errors and HTTP 5xx responses. Run with `node scripts/route-health-sweep.mjs`.

### ci/next-version.sh

Computes the next version from commit titles (used by `version-pr.yml` and the
staging and main version guards) and makes the develop, staging and main tags;
`next-version.test.sh` tests it.

### generate-invoice-dua-outline.py

Shapes the du'a at the foot of the invoice PDF (with its harakat) with HarfBuzz
and writes the glyph outlines to
`src/lib/services/invoice/invoice-pdf-dua-outline.json`. Run it again when the
du'a on the invoice page changes. Needs Noto Naskh Arabic Regular (OFL).

```bash
uv run --no-project --with uharfbuzz --with fonttools \
  python3 scripts/generate-invoice-dua-outline.py --font /path/to/NotoNaskhArabic-Regular.ttf
```

---

## Backend Scripts

All database operations, backup utilities, and data cleanup scripts are now
in `rihlaah-backend/scripts/`. See that repo for:

- `create-full-backup.sh`, `create_database_dump.sh`, `verify-backup.sh`
- `delete-*` data cleanup scripts
- `execute-sql-script.js`
- `test-edge-function.sh`
