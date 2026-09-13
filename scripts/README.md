# Scripts Directory

Platform tooling scripts for rihlaah-platform. Database and backend utility
scripts have been moved to `rihlaah-backend/scripts/`.

## Platform Tooling Scripts

### check-folder-limits.py

Validates folder structure rules: max files per folder and naming conventions.

```bash
python3 scripts/check-folder-limits.py           # warn mode (default)
python3 scripts/check-folder-limits.py --strict  # exit 1 on violations (Phase 5+)
```

Rules checked:

- Max 15 source files per folder (12 for ui/, forms/, layout/, modals/, dashboard/)
- `.tsx` component files in `components/` → PascalCase
- `.ts` utility files in `lib/` and `utils/` → kebab-case

### folderStructure.mjs

ESLint plugin config for `eslint-plugin-project-structure`. Imported by
`eslint.config.mjs`. Enforces naming conventions across components/, lib/,
utils/, hooks/, emails/.

### check-coverage.mjs

Test coverage reporting helper. Used in CI to validate coverage thresholds.

---

## Backend Scripts

All database operations, backup utilities, and data cleanup scripts are now
in `rihlaah-backend/scripts/`. See that repo for:

- `create-full-backup.sh`, `create_database_dump.sh`, `verify-backup.sh`
- `delete-*` data cleanup scripts
- `execute-sql-script.js`
- `test-edge-function.sh`
