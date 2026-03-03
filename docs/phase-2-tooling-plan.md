# Phase 2: Tooling & Developer Experience — Detailed Execution Plan

## Context

**Problem:** rihlaah-web has zero developer tooling — no ESLint, no Prettier config, no git hooks, no import sorting, no commit message enforcement, only 3 npm scripts (`dev`, `build`, `start`), and two duplicate date libraries. The project's own `.claude/rules/clean-code.md` rules have no automated enforcement. The `components/ui/` folder has 32 flat files, naming conventions are inconsistent (camelCase vs kebab-case), and imports are unordered across all files.

**Outcome:** A fully tooled codebase where: ESLint catches code quality issues in real-time, Prettier formats on save, imports auto-sort into consistent groups, pre-commit hooks block bad code, commit messages follow conventions, and new developers get zero-config onboarding via VS Code workspace settings.

**Branch:** `tooling/phase-2` from `main`. Atomic commits per step. No `src/` migration yet — all paths are current locations.

**Prerequisites:** Phase 1 (security) merged to `main`.

**First action:** Save this plan to `rihlaah-web/docs/phase-2-tooling-plan.md` so it lives with the codebase.

---

## Section A: Step-by-Step Execution

### Step 2.1 — Create `.editorconfig`

**New file:** `.editorconfig`

```ini
root = true

[*]
charset = utf-8
end_of_line = lf
indent_style = space
indent_size = 2
insert_final_newline = true
trim_trailing_whitespace = true
max_line_length = 100

[*.md]
trim_trailing_whitespace = false
max_line_length = off

[*.{yml,yaml}]
indent_size = 2

[Makefile]
indent_style = tab
```

**Why:** Ensures consistent editor behavior regardless of IDE. Without this, developers on different editors may introduce tabs vs spaces or CRLF inconsistencies.

**Validation:** Open a file in VS Code — indentation should follow these settings.

**Commit:** `chore: add .editorconfig for cross-editor consistency`

---

### Step 2.2 — ESLint setup (flat config + import sorting + all rules)

**Install dependencies:**

```bash
pnpm add -D eslint@9 @eslint/js typescript-eslint eslint-config-next eslint-plugin-react eslint-plugin-react-hooks eslint-plugin-simple-import-sort eslint-plugin-import-x eslint-import-resolver-typescript
```

**Note:** ESLint 9 (not 10) is required because `eslint-plugin-react@7.x` uses `context.getFilename()` which was removed in ESLint 10.

**New file:** `eslint.config.mjs`

```javascript
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import nextConfig from 'eslint-config-next';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import importX from 'eslint-plugin-import-x';

export default tseslint.config(
  // Base configs
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...nextConfig,

  // Global ignores
  {
    ignores: [
      '.next/',
      'node_modules/',
      'supabase/.temp/',
      'packages/',
      '**/*.generated.*',
      'public/',
    ],
  },

  // Main rules for all TS/TSX files
  {
    files: ['**/*.{ts,tsx}'],
    plugins: {
      'simple-import-sort': simpleImportSort,
      'import-x': importX,
    },
    rules: {
      // === Import organization ===
      'simple-import-sort/imports': [
        'error',
        {
          groups: [
            ['^\\u0000'], // Side effects ('use server', CSS)
            ['^node:'], // Node built-ins
            ['^react', '^next'], // React / Next.js
            ['^@supabase', '^@tiptap', '^@?\\w'], // Third-party packages
            ['^@/lib', '^@/components', '^@/utils', '^@/emails', '^@/hooks'],
            ['^\\.'], // Relative imports
            ['^.*\\u0000$'], // Type imports (last)
          ],
        },
      ],
      'simple-import-sort/exports': 'error',
      'import-x/no-duplicates': 'error',
      'import-x/first': 'error',
      'import-x/newline-after-import': 'error',
      'import-x/no-self-import': 'error',

      // === TypeScript ===
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
          fixStyle: 'separate-type-imports',
        },
      ],

      // === Clean code (from .claude/rules/clean-code.md) ===
      'max-lines-per-function': [
        'warn',
        {
          max: 50,
          skipBlankLines: true,
          skipComments: true,
        },
      ],
      'max-params': ['warn', { max: 3 }],
      complexity: ['warn', 10],
      'max-depth': ['warn', 4],
      'no-nested-ternary': 'warn',
      curly: ['error', 'all'],
      'id-length': [
        'warn',
        {
          min: 2,
          exceptions: ['i', 'j', 'x', 'y', 'e', '_'],
        },
      ],

      // === Code quality ===
      'no-console': ['warn', { allow: ['error', 'warn'] }],
      'no-restricted-imports': [
        'warn',
        {
          paths: [
            {
              name: '@supabase/supabase-js',
              importNames: ['createClient'],
              message: 'Use @/lib/supabaseAdminClient or @/lib/supabaseClient instead.',
            },
          ],
        },
      ],

      // === React ===
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },

  // Stricter rules for business logic (lib/ and utils/)
  {
    files: ['**/lib/**/*.ts', '**/utils/**/*.ts'],
    rules: {
      'no-magic-numbers': [
        'warn',
        {
          ignore: [0, 1, -1, 2, 100, 1000],
          ignoreArrayIndexes: true,
          ignoreDefaultValues: true,
        },
      ],
    },
  },

  // Relaxed rules for page components (inherently large during Phase 2)
  {
    files: ['**/app/**/page.tsx'],
    rules: {
      'max-lines-per-function': 'off',
    },
  },
);
```

**Why `eslint-plugin-simple-import-sort` over `@trivago/prettier-plugin-sort-imports`:** The Trivago plugin runs inside Prettier and can conflict with `prettier-plugin-tailwindcss`. `simple-import-sort` runs in ESLint, auto-fixes on save via `source.fixAll.eslint`, and gives fine-grained group control.

**Why `eslint-plugin-import-x` over `eslint-plugin-import`:** The original `eslint-plugin-import` has poor ESLint v9 flat config support. `eslint-plugin-import-x` is a maintained fork with native flat config support — drop-in replacement.

**Why `max-lines-per-function: 50` instead of `15` (per clean-code.md):** The codebase has pages with 5,000+ lines. Setting 15 would produce thousands of warnings and paralyze development. Start at 50, tighten to 30 in Phase 5, approach 15 in Phase 6.

**Why `no-restricted-imports` as `warn`:** 90 API route files create their own Supabase clients instead of using `lib/supabaseAdminClient.ts`. Cannot fix all at once — flag now, fix in Phase 5.

**Import sorting before/after example:**

Current state (`app/dashboard/organisator/reizen/[id]/page.tsx`):

```typescript
import { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { userService, tripService } from '@/lib/database';
import type { TripWithDetails } from '@/lib/types';
import OrganisatorHeader from '@/components/ui/OrganisatorHeader';
import { Copy, Plane, Edit2 } from 'lucide-react';
import DashboardTable, { type Column } from '@/components/ui/DashboardTable';
```

After auto-fix:

```typescript
import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import { Copy, Edit2, Plane } from 'lucide-react';

import { supabase } from '@/lib/supabaseClient';
import { tripService, userService } from '@/lib/database';
import DashboardTable from '@/components/ui/DashboardTable';
import OrganisatorHeader from '@/components/ui/OrganisatorHeader';

import type { TripWithDetails } from '@/lib/types';
import type { Column } from '@/components/ui/DashboardTable';
```

**Risk:** ESLint config incompatibility with `eslint-config-next` flat config. **Mitigation:** Test `pnpm lint` immediately after setup. If `eslint-config-next` does not support flat config natively, use `@next/eslint-plugin-next` directly instead.

**Validation:** `pnpm lint` runs without config errors. Warnings are expected — zero errors on import/formatting rules.

**Commit:** `chore: add ESLint flat config with import sorting and code quality rules`

---

### Step 2.3 — Prettier setup

**Install:**

```bash
pnpm add -D prettier-plugin-tailwindcss
```

(Note: `prettier` v3.7.4 is already in devDependencies.)

**New file:** `.prettierrc`

```json
{
  "semi": true,
  "singleQuote": true,
  "tabWidth": 2,
  "trailingComma": "all",
  "printWidth": 100,
  "plugins": ["prettier-plugin-tailwindcss"]
}
```

**New file:** `.prettierignore`

```
node_modules
.next
public
supabase/.temp
*.generated.*
pnpm-lock.yaml
```

**Validation:** `pnpm format:check` runs (will report many unformatted files — expected).

**Commit:** `chore: add Prettier config with Tailwind CSS class sorting`

---

### Step 2.4 — Package.json scripts

**File:** `package.json`

Add/update scripts:

```json
{
  "scripts": {
    "dev": "next dev --turbopack",
    "build": "next build --turbopack",
    "start": "next start",
    "lint": "eslint . --max-warnings 0",
    "lint:fix": "eslint . --fix",
    "format": "prettier --write \"**/*.{ts,tsx,json,md,css,mjs}\"",
    "format:check": "prettier --check \"**/*.{ts,tsx,json,md,css,mjs}\"",
    "type-check": "tsc --noEmit",
    "validate": "pnpm lint && pnpm type-check && pnpm build",
    "prepare": "husky"
  }
}
```

**Note:** `pnpm test` is NOT in `validate` yet — tests don't exist until Phase 3. Add it then.

**Note:** `prepare` script runs Husky setup automatically after `pnpm install` — zero manual steps for new developers.

**Validation:** Each script runs without error: `pnpm lint`, `pnpm format:check`, `pnpm type-check`, `pnpm build`.

**Commit:** `chore: add lint, format, type-check, and validate scripts`

---

### Step 2.5 — Husky + lint-staged

**Install:**

```bash
pnpm add -D husky lint-staged
pnpm exec husky init
```

**New file:** `.husky/pre-commit`

```bash
pnpm exec lint-staged
```

**Add to `package.json`:**

```json
{
  "lint-staged": {
    "*.{ts,tsx}": ["eslint --fix", "prettier --write"],
    "*.{json,md,css,mjs}": ["prettier --write"]
  }
}
```

**Risk:** None — lint-staged only processes staged files, not the entire codebase. Fast even on large commits.

**Validation:** Stage a file with bad formatting, attempt commit — it should auto-fix. Stage a file with a lint error that can't be auto-fixed — commit should be blocked.

**Commit:** `chore: add Husky pre-commit hook with lint-staged`

---

### Step 2.6 — Commitlint

**Install:**

```bash
pnpm add -D @commitlint/cli @commitlint/config-conventional
```

**New file:** `commitlint.config.mjs`

```javascript
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'feat',
        'fix',
        'refactor',
        'style',
        'docs',
        'test',
        'perf',
        'chore',
        'ci',
        'build',
        'revert',
      ],
    ],
    'subject-max-length': [2, 'always', 72],
    'body-max-line-length': [1, 'always', 100],
  },
};
```

**New file:** `.husky/commit-msg`

```bash
pnpm exec commitlint --edit "$1"
```

**Why:** The project's own `.claude/rules/feature-development.md` defines commit format (`<type>: <description>`) but nothing enforces it. Without automation, conventions decay.

**Validation:** Try `git commit -m "bad message"` — should be rejected. Try `git commit -m "feat: good message"` — should pass.

**Commit:** `chore: add commitlint with conventional commit enforcement`

---

### Step 2.7 — VS Code workspace config

**Update file:** `.vscode/settings.json`

```json
{
  "typescript.tsdk": "node_modules/typescript/lib",
  "typescript.enablePromptUseWorkspaceTsdk": true,
  "typescript.preferences.importModuleSpecifier": "non-relative",
  "typescript.preferences.includePackageJsonAutoImports": "off",
  "typescript.disableAutomaticTypeAcquisition": false,
  "editor.formatOnSave": true,
  "editor.defaultFormatter": "esbenp.prettier-vscode",
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": "explicit",
    "source.organizeImports": "never"
  },
  "[typescript]": {
    "editor.defaultFormatter": "esbenp.prettier-vscode"
  },
  "[typescriptreact]": {
    "editor.defaultFormatter": "esbenp.prettier-vscode"
  },
  "eslint.useFlatConfig": true,
  "files.exclude": {
    "**/packages/utils/lib": true,
    "packages/utils/lib/**": true
  }
}
```

**Critical change:** `importModuleSpecifier` changed from `"relative"` (current) to `"non-relative"`. The project uses `@/*` aliases but the current VS Code setting generates relative imports — contradicts the alias goal.

**Critical detail:** `source.organizeImports` must be `"never"`. VS Code's built-in import organizer conflicts with `eslint-plugin-simple-import-sort`. ESLint handles imports via `source.fixAll.eslint`.

**New file:** `.vscode/extensions.json`

```json
{
  "recommendations": [
    "dbaeumer.vscode-eslint",
    "esbenp.prettier-vscode",
    "editorconfig.editorconfig",
    "bradlc.vscode-tailwindcss"
  ]
}
```

**Why:** On first open, VS Code prompts to install recommended extensions. Zero-friction onboarding.

**Validation:** Open a `.tsx` file, make a formatting change, save — it should auto-format AND auto-sort imports.

**Commit:** `chore: update VS Code workspace settings for ESLint + Prettier on-save`

---

### Step 2.8 — Initial format pass

Run Prettier across the entire codebase:

```bash
pnpm format
```

**This MUST be a standalone commit** to keep `git blame` useful. Do not combine with any other change.

**Commit:** `style: apply Prettier formatting to entire codebase`

---

### Step 2.9 — Initial lint fix pass

Run ESLint auto-fix across the entire codebase:

```bash
pnpm lint:fix
```

This auto-fixes: import sorting, import grouping, type imports (`consistent-type-imports`), curly braces, duplicate imports. Manual fixes required for warnings (console.log, magic numbers, etc.) — those are addressed in later phases.

**This MUST be a standalone commit** to keep `git blame` useful.

**Commit:** `style: apply ESLint auto-fixes (import sorting, type imports, curly braces)`

---

### Step 2.10 — Consolidate date-fns to dayjs

**Keep:** `dayjs` (used in 3 files, lighter weight, better tree-shaking)
**Remove:** `date-fns` (used in 1 file)

**File to update:** `app/dashboard/organisator/page.tsx`

Find and replace `date-fns` usage:

```typescript
// BEFORE:
import { format } from 'date-fns';
format(date, 'yyyy-MM-dd');

// AFTER:
import dayjs from 'dayjs';
dayjs(date).format('YYYY-MM-DD');
```

Common conversions:

- `format(date, 'yyyy-MM-dd')` → `dayjs(date).format('YYYY-MM-DD')`
- `isAfter(a, b)` → `dayjs(a).isAfter(b)`
- `differenceInDays(a, b)` → `dayjs(a).diff(b, 'day')`

**How to find all usages:** `grep -r "from ['\"]date-fns" .` — should return 1 file.

Then remove:

```bash
pnpm remove date-fns
```

**Validation:** `pnpm build` succeeds. `grep -r "date-fns" .` returns zero results (excluding node_modules).

**Commit:** `refactor: consolidate date-fns to dayjs`

---

## Section B: Folder Structure & Naming Guidelines

Infrastructure is set up in Phase 2 (warn-only). File moves, renames, and restructuring happen in Phase 5. Two complementary tools enforce the rules:

1. **`scripts/check-folder-limits.py`** — Python script for **file count limits** per folder. Runs in warn mode by default (exit 0). In Phase 5, the `--strict` flag will block CI.
2. **`eslint-plugin-project-structure`** — ESLint plugin for **file naming conventions** (PascalCase, kebab-case). Runs as `warn` in Phase 2, promoted to `error` in Phase 5. Configured in `folderStructure.mjs`.

**Why two tools:** ESLint plugins cannot count files per folder (they lint individual files). The Python script cannot give real-time IDE feedback. Together they cover both concerns — naming violations show inline in VS Code, file count violations show on `pnpm check:folders`.

### Folder file limits

| Folder type            | Max files           | Phase 2 enforcement        | Phase 5 enforcement  |
| ---------------------- | ------------------- | -------------------------- | -------------------- |
| `components/ui`        | 12                  | `pnpm check:folders` warns | `--strict` blocks CI |
| `components/forms`     | 12                  | `pnpm check:folders` warns | `--strict` blocks CI |
| `components/layout`    | 12                  | `pnpm check:folders` warns | `--strict` blocks CI |
| `components/modals`    | 12                  | `pnpm check:folders` warns | `--strict` blocks CI |
| `components/dashboard` | 12                  | `pnpm check:folders` warns | `--strict` blocks CI |
| `lib/actions`          | 12                  | `pnpm check:folders` warns | `--strict` blocks CI |
| Any general folder     | **15 hard ceiling** | `pnpm check:folders` warns | `--strict` blocks CI |

**Enforcement tool:** `scripts/check-folder-limits.py` — a Python script that walks the source tree, checks file counts per folder and naming conventions. Neither Prettier nor ESLint can enforce filesystem layout.

**Usage:**

```bash
pnpm check:folders              # warn mode (default) — reports violations, exit 0
python3 scripts/check-folder-limits.py --strict   # strict mode — exit 1 on violations (Phase 5+)
```

**Rules checked:**

1. Max source files per folder (`.ts`, `.tsx` files only)
2. Naming conventions: `.tsx` components in `components/` must be PascalCase, `.ts` utilities in `lib/` and `utils/` must be kebab-case
3. Exemptions: Next.js convention files (`page.tsx`, `layout.tsx`, `route.ts`, etc.) and the entire `app/` directory (Next.js dictates naming there)

### Target `components/ui/` restructure (executed in Phase 5)

Current: 32 files flat in `components/ui/`

Target:

```
components/
  ui/          # Pure primitives — ~8 files
  forms/       # Form elements — ~6 files
  layout/      # Page structure & navigation — ~6 files
  modals/      # Domain modals — ~8 files
  dashboard/   # Dashboard widgets — ~4 files
```

### Naming conventions

Enforced by `eslint-plugin-project-structure` (warn in Phase 2, error in Phase 5). Config: `folderStructure.mjs`.

| File type                                            | Convention          | Example                  | ESLint token         |
| ---------------------------------------------------- | ------------------- | ------------------------ | -------------------- |
| React components (`.tsx`) in `components/`           | **PascalCase**      | `DesktopBookingView.tsx` | `{PascalCase}.tsx`   |
| Email templates (`.tsx`) in `emails/`                | **PascalCase**      | `InvoiceEmail.tsx`       | `{PascalCase}.tsx`   |
| Hooks (`.ts`) in `hooks/`                            | **use{PascalCase}** | `useBookingAnalytics.ts` | `use{PascalCase}.ts` |
| Everything else (utils, actions, constants, configs) | **kebab-case**      | `supabase-client.ts`     | `{kebab-case}.ts`    |

**Current violations (9):** All in `lib/` (camelCase files) and `utils/template.utils.ts`. These are reported as warnings in the IDE — renamed in Phase 5.

Files to rename in Phase 5:

- `supabaseClient.ts` → `supabase-client.ts`
- `authUtils.ts` → `auth-utils.ts`
- `roleUtils.ts` → `role-utils.ts`
- `supabaseAdminClient.ts` → `supabase-admin-client.ts`
- `automaticRoomAssignment.ts` → `automatic-room-assignment.ts`
- `organisationStorage.ts` → `organisation-storage.ts`
- `roleStorage.ts` → `role-storage.ts`

---

## Section C: Rule Tightening Timeline

All code-quality ESLint rules start as `warn` in Phase 2. They are progressively tightened:

| Phase            | Action                                                                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Phase 2**      | All code-quality rules as `warn`. Import/formatting rules as `error` (auto-fixable).                                                 |
| **Phase 4 (CI)** | CI runs `eslint --max-warnings 0` — warnings block PRs but not local dev.                                                            |
| **Phase 5**      | Tighten `max-lines-per-function` to `30`. Promote `no-restricted-imports` (Supabase) to `error`. Enable `no-magic-numbers` globally. |
| **Phase 6**      | Evaluate all remaining `warn` rules. Promote to `error` where the codebase complies. Target `max-lines-per-function: 15`.            |

---

## Section D: ESLint Rule ↔ Clean Code Rule Mapping

Shows how each rule in `.claude/rules/clean-code.md` maps to automated enforcement:

| `clean-code.md` rule                       | ESLint rule              | Phase 2 setting         | Target setting              |
| ------------------------------------------ | ------------------------ | ----------------------- | --------------------------- |
| "Functions: max 10 lines, never exceed 15" | `max-lines-per-function` | `['warn', { max: 50 }]` | `['error', { max: 15 }]`    |
| "Max 2-3 arguments"                        | `max-params`             | `['warn', { max: 3 }]`  | `['error', { max: 3 }]`     |
| "Single responsibility" (complexity proxy) | `complexity`             | `['warn', 10]`          | `['error', 10]`             |
| "No abbreviations"                         | `id-length`              | `['warn', { min: 2 }]`  | `['error', { min: 2 }]`     |
| "Separate commands from queries"           | No ESLint rule           | N/A                     | Document in guidelines only |

---

## Critical Files

These files are touched by multiple steps and need extra care:

- `package.json` — Steps 2.4, 2.5, 2.10 (scripts, lint-staged config, remove date-fns)
- `.vscode/settings.json` — Step 2.7 (update existing file — don't overwrite, merge with current settings)
- `app/dashboard/organisator/page.tsx` — Step 2.10 (date-fns → dayjs conversion)

## New Files Created

| File                             | Step | Purpose                                      |
| -------------------------------- | ---- | -------------------------------------------- |
| `.editorconfig`                  | 2.1  | Cross-editor consistency                     |
| `eslint.config.mjs`              | 2.2  | ESLint flat config with all rules            |
| `.prettierrc`                    | 2.3  | Prettier formatting config                   |
| `.prettierignore`                | 2.3  | Exclude build artifacts from formatting      |
| `.husky/pre-commit`              | 2.5  | Run lint-staged before commit                |
| `.husky/commit-msg`              | 2.6  | Validate commit messages                     |
| `commitlint.config.mjs`          | 2.6  | Conventional commit rules                    |
| `.vscode/extensions.json`        | 2.7  | Recommended extensions for onboarding        |
| `scripts/check-folder-limits.py` | 2.B  | Folder file-count & naming convention checks |
| `folderStructure.mjs`            | 2.B  | ESLint project-structure naming config       |

## Pre-Merge Verification Guide

Complete each step in order before creating the PR for `tooling/phase-2`.

---

### 1. Config files exist

Run these commands from the project root. Every file must exist.

```bash
# All must return a file path (not "No such file")
ls .editorconfig
ls eslint.config.mjs
ls .prettierrc
ls .prettierignore
ls commitlint.config.mjs
ls .husky/pre-commit
ls .husky/commit-msg
ls .vscode/settings.json
ls .vscode/extensions.json
ls scripts/check-folder-limits.py
ls folderStructure.mjs
```

**Pass criteria:** All 11 files exist.

---

### 2. Package.json scripts

```bash
cat package.json | grep -E '"(lint|lint:fix|format|format:check|type-check|validate|prepare|check:folders)"'
```

**Pass criteria:** All 8 scripts are present:

- `lint`, `lint:fix`, `format`, `format:check`, `type-check`, `validate`, `prepare`, `check:folders`

---

### 3. Prettier formatting

```bash
pnpm format:check
```

**Pass criteria:** Exits with code 0 (no unformatted files). If files are reported, run `pnpm format` and commit.

---

### 4. ESLint runs without config errors

```bash
pnpm exec eslint app/dashboard/organisator/page.tsx 2>&1 | head -5
```

**Pass criteria:** Output shows lint warnings/errors (not a crash or "TypeError"). The first line should be a file path, not an error stack trace. Example of a good first line:

```
/media/.../app/dashboard/organisator/page.tsx
```

---

### 5. Import sorting works

Pick any `.tsx` file and deliberately disorder the imports, then run:

```bash
pnpm exec eslint --fix app/dashboard/organisator/page.tsx
```

**Pass criteria:** Imports are auto-sorted into groups:

1. React / Next.js
2. Third-party packages
3. Internal `@/` imports
4. Relative imports
5. Type imports (last)

---

### 6. Pre-commit hook — auto-fix test

```bash
# Create a test file with bad formatting
echo 'const   x   =   1  ;' > /tmp/test-lint.ts
cp /tmp/test-lint.ts app/test-lint-staged.ts
git add app/test-lint-staged.ts
git commit -m "test: verify lint-staged auto-fix"
```

**Pass criteria:** The commit succeeds, and `app/test-lint-staged.ts` is auto-formatted (spacing fixed). After verifying, clean up:

```bash
git reset HEAD~1
rm app/test-lint-staged.ts
```

---

### 7. Pre-commit hook — block unfixable errors

```bash
# Create a file with an unfixable ESLint error (unused variable)
echo 'const unusedVariable = 42; export {};' > app/test-lint-block.ts
git add app/test-lint-block.ts
git commit -m "test: verify lint-staged blocks errors"
```

**Pass criteria:** The commit is **blocked** (lint-staged fails, ESLint reports `no-unused-vars` error). Clean up:

```bash
git reset HEAD
rm app/test-lint-block.ts
```

---

### 8. Commitlint — rejects bad messages

```bash
# Stage any file (even an empty change)
touch /tmp/commitlint-test && git add /tmp/commitlint-test 2>/dev/null
echo "test" >> .gitignore && git add .gitignore
git commit -m "bad message without type prefix"
```

**Pass criteria:** Commit is **rejected** by commitlint with an error like `type may not be empty`. Clean up:

```bash
git checkout -- .gitignore
```

---

### 9. Commitlint — accepts good messages

```bash
echo "# test" >> .gitignore && git add .gitignore
git commit -m "chore: test commitlint acceptance"
```

**Pass criteria:** Commit succeeds. Clean up:

```bash
git reset HEAD~1
git checkout -- .gitignore
```

---

### 10. VS Code integration (manual)

Open a `.tsx` file in VS Code (e.g., `app/dashboard/organisator/page.tsx`):

1. **Format on save:** Add a blank line, press `Ctrl+S` — blank line should be removed (Prettier).
2. **ESLint on save:** Disorder an import (move a `lucide-react` import above a `react` import), press `Ctrl+S` — import should snap back to the correct group.
3. **Extensions prompt:** If you haven't installed the recommended extensions, VS Code should show a notification suggesting them.

**Pass criteria:** All 3 behaviors work.

---

### 11. date-fns removed

```bash
grep -r "date-fns" --include="*.ts" --include="*.tsx" --include="*.json" . | grep -v node_modules | grep -v phase-2-tooling-plan
```

**Pass criteria:** Zero results (no source files reference date-fns).

---

### 12. .editorconfig respected

Open any `.ts` file in VS Code. Check the bottom-right status bar:

- Encoding: `UTF-8`
- End of Line: `LF`
- Indentation: `Spaces: 2`

**Pass criteria:** All three match the `.editorconfig` settings.

---

### 13. Folder structure check script

```bash
pnpm check:folders
```

**Pass criteria:** Script runs without errors and exits with code 0. Output shows a report with violations listed as warnings (not errors). Expected violations in Phase 2:

- `components/ui/` has 32 files (max 12) — will be restructured in Phase 5
- `lib/` has 16 files (max 15) — will be split in Phase 5
- Several `lib/*.ts` files with camelCase names — will be renamed in Phase 5

The script should end with: `⚠ Non-blocking — these will become errors in Phase 5`

---

### 14. ESLint naming conventions (eslint-plugin-project-structure)

```bash
pnpm exec eslint lib/supabaseClient.ts 2>&1 | grep "project-structure"
```

**Pass criteria:** Output includes `project-structure/folder-structure` warning. The message should say `File 'supabaseClient.ts' is invalid` with `Allowed names = {kebab-case}.ts`. This confirms the ESLint plugin is detecting naming violations inline.

Also verify a correctly named file passes:

```bash
pnpm exec eslint lib/flight-api.ts 2>&1 | grep "project-structure"
```

**Pass criteria:** No `project-structure/folder-structure` output (file name is valid kebab-case).

---

### Summary

| #   | Check                     | Command / Action                         | Expected                       |
| --- | ------------------------- | ---------------------------------------- | ------------------------------ |
| 1   | Config files exist        | `ls` on 11 files                         | All exist                      |
| 2   | Scripts present           | `grep` package.json                      | 8 scripts found                |
| 3   | Prettier passes           | `pnpm format:check`                      | Exit code 0                    |
| 4   | ESLint runs               | `pnpm exec eslint <file>`                | Lint output, no crash          |
| 5   | Import sorting            | `pnpm exec eslint --fix <file>`          | Imports grouped correctly      |
| 6   | Pre-commit auto-fix       | Commit badly formatted file              | Auto-fixed, commit succeeds    |
| 7   | Pre-commit blocks errors  | Commit file with unused var              | Commit blocked                 |
| 8   | Commitlint rejects        | `git commit -m "bad message"`            | Commit blocked                 |
| 9   | Commitlint accepts        | `git commit -m "chore: good message"`    | Commit succeeds                |
| 10  | VS Code integration       | Manual save test                         | Format + lint on save          |
| 11  | date-fns removed          | `grep` source files                      | Zero results                   |
| 12  | .editorconfig respected   | Check VS Code status bar                 | UTF-8, LF, Spaces: 2           |
| 13  | Folder structure check    | `pnpm check:folders`                     | Runs, warns, exit 0            |
| 14  | ESLint naming conventions | `pnpm exec eslint lib/supabaseClient.ts` | Shows folder-structure warning |

---

## Implementation Status

**Branch:** `tooling/phase-2` (10 commits)

### Step Status

| Step | Description                         | Status | Commits                                                            |
| ---- | ----------------------------------- | ------ | ------------------------------------------------------------------ |
| 2.1  | `.editorconfig`                     | Done   | 1                                                                  |
| 2.2  | ESLint flat config + import sorting | Done   | 1 (ESLint 9, not 10 — `eslint-plugin-react` incompatible with v10) |
| 2.3  | Prettier setup                      | Done   | 1                                                                  |
| 2.4  | Package.json scripts                | Done   | 1                                                                  |
| 2.5  | Husky + lint-staged                 | Done   | 1                                                                  |
| 2.6  | Commitlint                          | Done   | 1                                                                  |
| 2.7  | VS Code workspace config            | Done   | 1                                                                  |
| 2.8  | Initial format pass                 | Done   | 1 (406 files, standalone commit)                                   |
| 2.9  | Initial lint fix pass               | Done   | 1 (199 files, standalone commit)                                   |
| 2.10 | Consolidate date-fns → dayjs        | Done   | 1 (unused imports removed, package removed)                        |

### Post-implementation notes

- `pnpm lint` reports 395 errors (mostly `@typescript-eslint/no-unused-vars`) and 4048 warnings — these are pre-existing code issues, not config problems
- `pnpm build` has pre-existing type errors in `app/(public)/book/` components (type mismatches in `BookingContentWrapper.tsx` and `TabNavigation.tsx`) — not introduced by Phase 2
- `pnpm format:check` passes (all files formatted)
- `pnpm type-check` has pre-existing errors in `supabase/functions/` (Deno runtime types)
