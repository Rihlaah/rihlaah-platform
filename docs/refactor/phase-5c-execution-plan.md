# Phase 5C — Execution Plan: Split database.ts into Domain Repositories

> **Status:** READY FOR EXECUTION
> **Branch:** `refactor/phase-5c-split-database`
> **Risk:** MEDIUM — pure structural refactor with lint cleanup, backward-compatible via re-export shim
> **Prerequisites:** Phase 5A complete (src/ skeleton, supabase singletons in place)

---

## Context

`lib/database.ts` is an 8170-line god file containing 17 service objects and 158+ async methods. This plan splits it into 10 domain-specific repository files under `src/lib/repositories/`, with a barrel `index.ts` for re-exports. The 48 consuming files continue working via a backward-compatible re-export shim that replaces the original `database.ts`.

---

## Key Design Decisions

1. **Extract AND clean** — `pnpm lint` uses `--max-warnings 0`, so every `warn`-level lint rule becomes a hard failure. Each repository file must be fully lint-clean during extraction: remove `console.log`, fix `any` types, address magic numbers, respect `max-lines-per-function` (50 lines), use `import type`, sort imports.
2. **kebab-case filenames** — The Phase 5 refactor doc uses `organization.repository.ts` (dots), but `folder-structure.mjs` enforces `{kebab-case}.ts`. Use `organization-repository.ts` (hyphens) to pass `pnpm check:structure`.
3. **Cross-repo imports are OK** — Services call each other (e.g., `tripService.create()` → `subscriptionPlanService`). Import directly between repository files. ES module circular references resolve fine since all calls are inside async methods (runtime), not at module load time.
4. **Use canonical singletons** — Import `supabase` from `@/lib/supabase/client` and `getSupabaseAdmin` from `@/lib/supabase/admin` (not the old inline version from `database.ts`).
5. **Skip booking-repository.ts** — Not in `database.ts`; it's a future API-route extraction task (Phase 5E).
6. **`getSupabaseAdmin` re-export** — 5 files import it from `@/lib/database`. The final shim must re-export it from `@/lib/supabase/admin`.

---

## Lint Rules to Satisfy in New Files

All set to `warn` in `eslint.config.mjs`, but `--max-warnings 0` makes them hard errors:

| Rule                                         | Constraint                                            | Action during extraction                 |
| -------------------------------------------- | ----------------------------------------------------- | ---------------------------------------- |
| `no-console`                                 | Only `console.error`/`console.warn` allowed           | Remove all `console.log`                 |
| `max-lines-per-function`                     | max 50 lines (skip blanks/comments)                   | Split large methods into private helpers |
| `@typescript-eslint/no-explicit-any`         | No `any` types                                        | Replace with proper types                |
| `max-params`                                 | max 3 params                                          | Use object params where >3               |
| `complexity`                                 | max 10                                                | Reduce branching                         |
| `max-depth`                                  | max 4                                                 | Flatten nested blocks                    |
| `no-magic-numbers`                           | Applies to `**/lib/**/*.ts`                           | Extract named constants                  |
| `@typescript-eslint/consistent-type-imports` | Must use `import type`                                | Separate type imports                    |
| `simple-import-sort/imports`                 | Sorted import groups                                  | Follow configured group order            |
| `no-restricted-imports`                      | No direct `createClient` from `@supabase/supabase-js` | Use `@/lib/supabase/*`                   |

---

## Path Resolution

`tsconfig.json` has `@/*` mapped to `["./src/*", "./*"]`:

| Import path             | Resolves to                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------- |
| `@/lib/repositories/*`  | `src/lib/repositories/*`                                                            |
| `@/lib/supabase/client` | `src/lib/supabase/client.ts`                                                        |
| `@/lib/supabase/admin`  | `src/lib/supabase/admin.ts`                                                         |
| `@/lib/types`           | `lib/types.ts` (root — first match `src/lib/types.ts` doesn't exist, falls through) |
| `@/lib/database`        | `lib/database.ts` (root — `src/lib/database.ts` doesn't exist, falls through)       |

---

## Repository Mapping

| Target file                   | Source services from `database.ts`                                                                                                | Approx lines | Cross-repo dependencies                                                            |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------- |
| `trip-settings-repository.ts` | `tripSettingsService`                                                                                                             | ~104         | None                                                                               |
| `room-repository.ts`          | `roomTypeCountsService`, `roomAvailabilityService`, `unassignedPilgrimReasonsService`, `roomAssignmentService`, `roomCopyService` | ~1299        | None                                                                               |
| `user-repository.ts`          | `userService`                                                                                                                     | ~1111        | None                                                                               |
| `guide-repository.ts`         | `guideService`                                                                                                                    | ~831         | None                                                                               |
| `pilgrim-repository.ts`       | `pilgrimService`                                                                                                                  | ~932         | None                                                                               |
| `group-repository.ts`         | `groupService`                                                                                                                    | ~950         | None                                                                               |
| `subscription-repository.ts`  | `subscriptionPlanService`, `organizationSubscriptionService`                                                                      | ~745         | `organisatieService`, `organisatorService`, `tripService`                          |
| `organizer-repository.ts`     | `organisatorService`                                                                                                              | ~607         | `subscriptionPlanService`                                                          |
| `trip-repository.ts`          | `tripService`                                                                                                                     | ~861         | `subscriptionPlanService`, `tripSettingsService`                                   |
| `organization-repository.ts`  | `organisatieService`, `organisatieWithOrganisatorsService`                                                                        | ~681         | `organizationSubscriptionService`, `subscriptionPlanService`, `organisatorService` |
| `index.ts`                    | Barrel re-export of all services                                                                                                  | ~25          | All repositories                                                                   |

---

## Cross-Service Dependency Graph

```
organisatieService ──────► organizationSubscriptionService.hasActiveSubscription()
                    ──────► subscriptionPlanService.getLimitsForOrganisatie()
                    ──────► organisatorService.getActiveCountByOrganisatieId()

organisatorService ──────► subscriptionPlanService.getLimitsForOrganisatie()

organisatieWithOrganisatorsService ──► organisatieService.create()
                                   ──► organisatorService.createWithUser() / delete()
                                   ──► organizationSubscriptionService.create()

organizationSubscriptionService ──► organisatieService.update()   ← CIRCULAR
                                ──► organisatorService.enforceOrganisatorLimits()

subscriptionPlanService ──────► tripService.getActiveTripsCount()   ← CIRCULAR (via subscription ↔ trip)

tripService ──────► subscriptionPlanService.getLimitsForOrganisatie()
            ──────► tripSettingsService.getOrCreate()
```

**Circular references:** ES modules handle this via live bindings. All cross-service calls happen inside `async` methods (runtime), not at module load time, so both modules are fully initialized before any cross-call occurs.

---

## Extraction Order & Commit Sequence

Extract leaf nodes (no outgoing cross-service deps) first, then the circular-dep group.

### Phase A — Leaf repositories (no cross-deps)

**Commit 1:** `refactor: extract trip-settings-repository from database.ts`

- Create `src/lib/repositories/trip-settings-repository.ts` with `tripSettingsService`
- Lines 6768–6871 from `database.ts`
- In `database.ts`: replace service body with re-export

**Commit 2:** `refactor: extract room-repository from database.ts`

- Create `src/lib/repositories/room-repository.ts` with 5 room services
- Lines 6872–8170 from `database.ts`
- In `database.ts`: replace with re-exports

**Commit 3:** `refactor: extract user-repository from database.ts`

- Create `src/lib/repositories/user-repository.ts` with `userService`
- Lines 1338–2448 from `database.ts`

**Commit 4:** `refactor: extract guide-repository from database.ts`

- Create `src/lib/repositories/guide-repository.ts` with `guideService`
- Lines 3194–4024 from `database.ts`

**Commit 5:** `refactor: extract pilgrim-repository from database.ts`

- Create `src/lib/repositories/pilgrim-repository.ts` with `pilgrimService`
- Lines 4025–4956 from `database.ts`

**Commit 6:** `refactor: extract group-repository from database.ts`

- Create `src/lib/repositories/group-repository.ts` with `groupService`
- Lines 5818–6767 from `database.ts`

### Phase B — Circular-dep repositories

**Commit 7:** `refactor: extract subscription-repository from database.ts`

- Create `src/lib/repositories/subscription-repository.ts`
- Lines 2449–3193 from `database.ts`
- Cross-deps → temporarily import `organisatieService`, `organisatorService`, `tripService` from `@/lib/database`

**Commit 8:** `refactor: extract organizer-repository from database.ts`

- Create `src/lib/repositories/organizer-repository.ts`
- Lines 597–1203 from `database.ts`
- Import `subscriptionPlanService` from `./subscription-repository`
- Update `subscription-repository.ts`: change `organisatorService` import → `./organizer-repository`

**Commit 9:** `refactor: extract trip-repository from database.ts`

- Create `src/lib/repositories/trip-repository.ts`
- Lines 4957–5817 from `database.ts`
- Import from `./subscription-repository` and `./trip-settings-repository`
- Update `subscription-repository.ts`: change `tripService` import → `./trip-repository`

**Commit 10:** `refactor: extract organization-repository from database.ts`

- Create `src/lib/repositories/organization-repository.ts`
- Lines 50–596 + 1204–1337 from `database.ts`
- Import from `./subscription-repository`, `./organizer-repository`
- Update `subscription-repository.ts`: change `organisatieService` import → `./organization-repository`

### Phase C — Finalize

**Commit 11:** `refactor: add repositories barrel index`

- Create `src/lib/repositories/index.ts` re-exporting all services from all repository files
- Delete `src/lib/repositories/.keep`

**Commit 12:** `refactor: replace database.ts with re-export shim`

- Replace entire `lib/database.ts` with:
  ```typescript
  export * from '@/lib/repositories';
  export { getSupabaseAdmin } from '@/lib/supabase/admin';
  ```

---

## Repository File Template

```typescript
import { supabase } from '@/lib/supabase/client';
import { getSupabaseAdmin } from '@/lib/supabase/admin'; // only if needed
import { subscriptionPlanService } from './subscription-repository'; // only if cross-dep

import type { Organisatie, OrganisatieFormData } from '@/lib/types';

// Named constants for magic numbers
const DEFAULT_MAX_GROUP_SIZE = 15;

export const someService = {
  async getById(id: string): Promise<Organisatie> {
    const { data, error } = await supabase.from('organisaties').select('*').eq('id', id).single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Organisatie;
  },
};
```

### Import sort order (per eslint config)

1. Side effects (`'use server'`)
2. Node built-ins (`node:`)
3. React / Next.js
4. Third-party (`@supabase`, etc.)
5. Internal (`@/lib`, `@/components`)
6. Relative (`./`)
7. Type imports (last)

---

## Files Created/Modified

| File                                               | Action                                     |
| -------------------------------------------------- | ------------------------------------------ |
| `src/lib/repositories/trip-settings-repository.ts` | Create                                     |
| `src/lib/repositories/room-repository.ts`          | Create                                     |
| `src/lib/repositories/user-repository.ts`          | Create                                     |
| `src/lib/repositories/guide-repository.ts`         | Create                                     |
| `src/lib/repositories/pilgrim-repository.ts`       | Create                                     |
| `src/lib/repositories/group-repository.ts`         | Create                                     |
| `src/lib/repositories/subscription-repository.ts`  | Create                                     |
| `src/lib/repositories/organizer-repository.ts`     | Create                                     |
| `src/lib/repositories/trip-repository.ts`          | Create                                     |
| `src/lib/repositories/organization-repository.ts`  | Create                                     |
| `src/lib/repositories/index.ts`                    | Create                                     |
| `lib/database.ts`                                  | Progressively gutted → thin re-export shim |
| `src/lib/repositories/.keep`                       | Delete                                     |

---

## Verification (after every commit)

Scoped to new/modified files only — pre-existing errors in other files are ignored.

```bash
# Lint only our new repository files + the modified database.ts shim
npx eslint src/lib/repositories/ lib/database.ts --max-warnings 0

# Build the full project (verifies imports, types, no broken references)
pnpm build

# Folder structure checks
pnpm check:folders
pnpm check:structure
```

**Why scoped lint?** `pnpm lint` runs on the entire codebase and may have pre-existing warnings in files we didn't touch. Per the task constraint: "You may ignore errors originating from files outside the code you created or modified."

---

## Follow-up Tasks (not in scope of 5C)

- Create `booking-repository.ts` from API route queries (Phase 5E)
- Update 48 consuming files to import from `@/lib/repositories` directly instead of via the `@/lib/database` shim
- Further refactor functions to ≤15 lines per clean-code rule (eslint allows 50, we aim for 15 incrementally)
