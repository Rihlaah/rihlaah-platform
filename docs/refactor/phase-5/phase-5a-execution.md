# Phase 5A — Execution Plan: src/ Migration + Supabase Centralization

> **Status:** IN PROGRESS
> **Branch:** `refactor/phase-5a-src-migration`
> **Base:** `develop`
> **Spec:** `docs/refactor/phase-5-refactor.md` — Sub-phase 5A

---

## Goal

Establish `src/` as the authoritative source root by:

1. Fixing any skeleton discrepancies vs. the spec
2. Creating centralized Supabase client singletons
3. Migrating leaf/simple files one at a time — no splits, no refactors
4. Updating `folderStructure.mjs` to reference `src/` paths
5. Flipping the `@/` path alias to `./src/*` as the final step

Complex migrations (splits, refactors) are deferred: `database.ts` → 5C, `email.ts` → 5D, everything else → 5E/5F.

---

## Validation Command

Run after every file move and config change:

```bash
pnpm build && pnpm lint && pnpm test
```

`pnpm build` includes TypeScript compilation via Next.js. All three must pass before committing.

---

## Import Strategy During Migration

The `@/` alias stays at `./*` (root) throughout Steps 1–3. This allows existing code to keep working.

For each file moved to `src/`:

- **Moved file imports other unmoved files:** keep using `@/lib/...` — resolves correctly to root
- **Root files that import the moved file:** leave a re-export shim at the original path
  ```typescript
  // lib/utils.ts  (shim — remove in Step 5)
  export * from '../src/lib/helpers/utils';
  ```
- **Shims are removed** in Step 5 (alias flip), not before

---

## Step 0 — Documentation

Write this file to `docs/refactor/phase-5a-execution.md`.

**Commit:** `docs: add phase 5A execution plan`

---

## Step 1 — Fix Skeleton Discrepancies

The scaffolded `src/` skeleton diverges from the spec:

| Issue            | Current                                    | Spec                                |
| ---------------- | ------------------------------------------ | ----------------------------------- |
| Room service dir | `src/lib/services/room/`                   | `src/lib/services/room-assignment/` |
| Missing          | —                                          | `src/lib/services/storage/`         |
| Extra (keep)     | `services/subscription/`, `services/user/` | Not listed, but valid additions     |

Actions:

- Rename `src/lib/services/room/` → `src/lib/services/room-assignment/`
- Add `src/lib/services/storage/.keep`
- Verify `src/middleware.ts` placeholder exists (add `.keep` if missing)

**Commit:** `chore: fix src/ skeleton discrepancies`

---

## Step 2 — Create Supabase Client Singletons (spec: 5A.4)

New files in `src/lib/supabase/`. Net-new — no existing imports break.

### `src/lib/supabase/admin.ts`

Singleton service-role client. Replaces all inline `createClient(...SERVICE_ROLE...)` calls.

```typescript
import { createClient, SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Missing Supabase environment variables');
  client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  return client;
}
```

### `src/lib/supabase/browser.ts`

Browser SSR client. Replaces `lib/supabaseClient.ts`.

```typescript
import { createBrowserClient } from '@supabase/ssr';

export function createSupabaseBrowserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
```

### `src/lib/supabase/server.ts`

Per-request server client (cookie-based).

```typescript
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (c) =>
          c.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    },
  );
}
```

### `src/lib/supabase/index.ts`

```typescript
export { getSupabaseAdmin } from './admin';
export { createSupabaseBrowserClient } from './browser';
export { createSupabaseServerClient } from './server';
```

**Commit:** `feat: add centralized supabase client singletons in src/lib/supabase/`

---

## Step 3 — File Migrations (spec: 5A.5)

One commit per move. Format: `refactor: move <source> to src/<destination>`

| #   | From                                  | To                                        | Shim needed? | Notes                                               |
| --- | ------------------------------------- | ----------------------------------------- | :----------: | --------------------------------------------------- |
| 1   | `emails/`                             | `src/emails/`                             |      No      | Directory move                                      |
| 2   | `lib/constants/countries.ts`          | `src/lib/constants/countries.ts`          |      No      | Leaf, no callers                                    |
| 3   | `lib/constants/nationalities.ts`      | `src/lib/constants/nationalities.ts`      |      No      | Leaf, no callers                                    |
| 4   | `lib/constants/medical-conditions.ts` | `src/lib/constants/medical-conditions.ts` |      No      | Leaf, no callers                                    |
| 5   | `lib/constants/branding.ts`           | `src/lib/constants/branding.ts`           |      No      | Constants subdir stays                              |
| 6   | `lib/travel-data.ts`                  | `src/lib/constants/airports.ts`           |     Yes      | Rename; shim at `lib/travel-data.ts`                |
| 7   | `lib/utils.ts`                        | `src/lib/helpers/utils.ts`                |     Yes      | Shim at `lib/utils.ts`                              |
| 8   | `lib/api-error.ts`                    | `src/lib/helpers/api-error.ts`            |     Yes      | Shim at `lib/api-error.ts`                          |
| 9   | `lib/rate-limit.ts`                   | `src/lib/helpers/rate-limit.ts`           |     Yes      | Refactor deferred to 5E                             |
| 10  | `lib/roleUtils.ts`                    | `src/lib/helpers/role-utils.ts`           |     Yes      | Rename; shim at `lib/roleUtils.ts`                  |
| 11  | `lib/roleStorage.ts`                  | `src/lib/storage/role-storage.ts`         |     Yes      | Shim at `lib/roleStorage.ts`                        |
| 12  | `lib/organisationStorage.ts`          | `src/lib/storage/organisation-storage.ts` |     Yes      | Shim at `lib/organisationStorage.ts`                |
| 13  | `lib/trip-utils.ts`                   | `src/lib/helpers/trip-utils.ts`           |     Yes      | Refactor deferred to 5E                             |
| 14  | `lib/supabaseClient.ts`               | DELETE                                    |      —       | Update all callers to `createSupabaseBrowserClient` |
| 15  | `lib/supabaseAdminClient.ts`          | DELETE                                    |      —       | Update all callers to `getSupabaseAdmin()`          |
| 16  | `lib/auth.ts`                         | `src/lib/auth/auth.ts`                    |     Yes      | Shim at `lib/auth.ts`                               |
| 17  | `lib/authAdmin.ts`                    | `src/lib/auth/auth-admin.ts`              |     Yes      | Refactor deferred to 5E                             |
| 21  | `utils/public-page-defaults.ts`       | `src/lib/utils/public-page-defaults.ts`   |     Yes      | Shim at `utils/public-page-defaults.ts`             |
| 23  | `hooks/useBookingAnalytics.ts`        | `src/hooks/useBookingAnalytics.ts`        |     Yes      | Refactor deferred to 5E                             |

### Deferred (not in 5A)

| #   | File                             | Deferred to | Reason                     |
| --- | -------------------------------- | ----------- | -------------------------- |
| 18  | `lib/authUtils.ts`               | 5E          | Split into 3 files         |
| 19  | `lib/flight-api.ts`              | 5E          | Split into 2 files         |
| 20  | `lib/automaticRoomAssignment.ts` | 5E          | Split into 3 files         |
| 22  | `utils/template.utils.ts`        | 5E          | Split into 2 files         |
| 24  | `lib/email.ts`                   | 5D          | Split into 11 modules      |
| 25  | `lib/actions/`                   | 5E          | Full directory             |
| 26  | `lib/database.ts`                | 5C          | Split into 12 repositories |
| 27  | `lib/types.ts`                   | 5F          | Split into 7 type files    |
| 28  | `components/`                    | 5E          | Full directory             |
| 29  | `middleware.ts`                  | 5E          | Minor refactor needed      |
| 30  | `app/`                           | 5E          | Full Next.js app directory |

---

## Step 4 — Update folderStructure.mjs (spec: 5A.3)

Update `scripts/folderStructure.mjs`:

- Structure rules reference `src/components/`, `src/lib/`, `src/hooks/`, `src/emails/`
- `ignorePatterns` adds `src/app/**`
- Keep `app/**` ignored until `app/` moves in 5E

**Commit:** `chore: update folderStructure.mjs for src/ root`

---

## Step 5 — Flip Path Alias (spec: 5A.2)

After all Step 3 moves are complete and validated:

1. Delete all re-export shims from Step 3
2. `tsconfig.json`: `"@/*": ["./src/*"]`
3. `vitest.config.ts`: `'@': path.resolve(__dirname, './src')`
4. `vitest.config.ts` coverage: update paths from `lib/**` → `src/lib/**`, etc.
5. Verify no broken `@/` imports remain

**Commit:** `chore: update @/ path alias to src/`

---

## Final Verification Checklist

```bash
pnpm build && pnpm lint && pnpm test
```

- [ ] `grep -rn "from '@/lib" src/` — all resolve via `src/lib/`
- [ ] `grep -rn "supabaseAdmin\b" . --include="*.ts" --include="*.tsx"` — only in `src/lib/supabase/admin.ts`
- [ ] No `.keep` files remain in `src/lib/supabase/`
- [ ] No re-export shims remain at root `lib/`, `utils/`, `hooks/`
- [ ] `pnpm build` — zero TypeScript errors
- [ ] `pnpm lint` — zero ESLint errors/warnings
- [ ] `pnpm test` — all tests pass
