# Phase 5C — Split database.ts into Domain Repositories

> **Status:** COMPLETE
> **Branch:** `refactor/phase-5c-split-database` (from `refactor/phase-5a-src-migration`)
> **Risk:** MEDIUM — pure structural refactor, backward-compatible via re-export shim
> **Prerequisites:** Phase 5A complete (src/ skeleton, supabase singletons in place)

---

## Summary

Split the 8170-line `lib/database.ts` god file (17 service objects, 158+ async methods) into 10 domain-specific repository files under `src/lib/repositories/`. A barrel `index.ts` re-exports all services, and a thin shim at `src/lib/database.ts` maintains backward compatibility for 48 consuming files that import from `@/lib/database`.

---

## What Changed

| File                                               | Action                                                                 |
| -------------------------------------------------- | ---------------------------------------------------------------------- |
| `src/lib/repositories/trip-settings-repository.ts` | Created — `tripSettingsService`                                        |
| `src/lib/repositories/room-repository.ts`          | Created — 5 room services                                              |
| `src/lib/repositories/user-repository.ts`          | Created — `userService`                                                |
| `src/lib/repositories/guide-repository.ts`         | Created — `guideService`                                               |
| `src/lib/repositories/pilgrim-repository.ts`       | Created — `pilgrimService`                                             |
| `src/lib/repositories/group-repository.ts`         | Created — `groupService`                                               |
| `src/lib/repositories/subscription-repository.ts`  | Created — `subscriptionPlanService`, `organizationSubscriptionService` |
| `src/lib/repositories/organizer-repository.ts`     | Created — `organisatorService`                                         |
| `src/lib/repositories/trip-repository.ts`          | Created — `tripService`                                                |
| `src/lib/repositories/organization-repository.ts`  | Created — `organisatieService`, `organisatieWithOrganisatorsService`   |
| `src/lib/repositories/index.ts`                    | Created — barrel re-export                                             |
| `src/lib/database.ts`                              | Created — thin re-export shim                                          |
| `lib/database.ts`                                  | Deleted (8170 lines)                                                   |
| `src/lib/repositories/.keep`                       | Deleted                                                                |
| `lib/authUtils.ts`                                 | Updated — `import('./database')` → `import('@/lib/database')`          |

**Net change:** 16 files, +7780 / -8172 lines

---

## Key Design Decisions

1. **Backward-compatible shim** — `src/lib/database.ts` re-exports everything from `@/lib/repositories` + `getSupabaseAdmin` from `@/lib/supabase/admin`. All 48 consuming files continue to work without changes.
2. **kebab-case filenames** — `organization-repository.ts` (not `organization.repository.ts`) to pass `pnpm check:structure`.
3. **Direct cross-repo imports** — Services that call each other import directly between repository files (e.g., `./subscription-repository`). ES module circular references resolve fine since all calls are inside async methods (runtime), not at module load time.
4. **Canonical singletons** — Import `supabase` from `@/lib/supabase/client` and `getSupabaseAdmin` from `@/lib/supabase/admin`.
5. **Service names preserved** — All exports keep their original names (`userService`, `tripService`, etc.) for backward compatibility.
6. **3 functions deferred to Phase 5E** — `tryAssignmentStrategy`, `fetchAndMapRelatedPilgrims`, `removePilgrimWithReason` have `eslint-disable-next-line max-lines-per-function` comments, to be split in Phase 5E clean code pass.

---

## Repository Mapping

| Repository file               | Exported services                                                                                                                 | Lines |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `trip-settings-repository.ts` | `tripSettingsService`                                                                                                             | 89    |
| `room-repository.ts`          | `roomTypeCountsService`, `roomAvailabilityService`, `unassignedPilgrimReasonsService`, `roomAssignmentService`, `roomCopyService` | 1213  |
| `user-repository.ts`          | `userService`                                                                                                                     | 951   |
| `guide-repository.ts`         | `guideService`                                                                                                                    | 690   |
| `pilgrim-repository.ts`       | `pilgrimService`                                                                                                                  | 977   |
| `group-repository.ts`         | `groupService`                                                                                                                    | 988   |
| `subscription-repository.ts`  | `subscriptionPlanService`, `organizationSubscriptionService`                                                                      | 695   |
| `organizer-repository.ts`     | `organisatorService`                                                                                                              | 518   |
| `trip-repository.ts`          | `tripService`                                                                                                                     | 760   |
| `organization-repository.ts`  | `organisatieService`, `organisatieWithOrganisatorsService`                                                                        | 600   |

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

subscriptionPlanService ──────► tripService.getActiveTripsCount()   ← CIRCULAR

tripService ──────► subscriptionPlanService.getLimitsForOrganisatie()
            ──────► tripSettingsService.getOrCreate()
            ──────► roomAssignmentService (dynamic import)
            ──────► groupService (dynamic import)

pilgrimService ──────► roomAssignmentService (static import)
```

Circular references are resolved via ES module live bindings — all cross-service calls happen inside `async` methods (runtime), not at module load time.

---

## Commit History

```
c64efd1 refactor: move database.ts shim to src/lib/
15add9c docs: add phase 5C execution plan
ec235e3 refactor: replace database.ts with re-export shim
6cd44a2 refactor: add repositories barrel index
8ead44c refactor: fix organization-repository cross-deps
bef44ab refactor: fix trip-repository cross-deps
8aed8f2 refactor: fix organizer-repository cross-deps and signatures
5d3dee6 refactor: extract subscription-repository from database.ts
b5a7737 refactor: extract group-repository from database.ts
c128842 refactor: extract pilgrim-repository from database.ts
873aa33 refactor: extract guide-repository from database.ts
684b6d6 refactor: extract user-repository from database.ts
91e1f96 refactor: extract room-repository from database.ts
3eab212 refactor: extract trip-settings-repository from database.ts
727d78d feat: extract organisatieService into organization-repository
e5711c7 feat: extract tripService into trip-repository
c13ecf2 feat: extract organisatorService into organizer-repository
```

---

## How to Test

This is a **pure structural refactor** — no behavior changes. All service methods, return types, and error handling are identical to the original `database.ts`. Testing focuses on verifying nothing broke.

### Automated checks

```bash
# Type checking (fast)
pnpm exec tsc --noEmit

# Lint new repository files (scoped — ignores pre-existing warnings elsewhere)
pnpm exec eslint src/lib/repositories/ src/lib/database.ts --max-warnings 0

# Prettier formatting
pnpm exec prettier --check src/lib/repositories/ src/lib/database.ts

# Full production build
pnpm build

# Folder structure
pnpm check:folders
pnpm check:structure
```

### CLI verification tests

Run these one-liners from the project root to verify exports, imports, and structure are correct:

```bash
# 1. Verify all 17 services are exported from the barrel index
node -e "
  const idx = require('fs').readFileSync('src/lib/repositories/index.ts','utf8');
  const expected = [
    'groupService','guideService','organisatieService','organisatieWithOrganisatorsService',
    'organisatorService','pilgrimService','roomAssignmentService','roomAvailabilityService',
    'roomCopyService','roomTypeCountsService','unassignedPilgrimReasonsService',
    'organizationSubscriptionService','subscriptionPlanService','tripService',
    'tripSettingsService','userService'
  ];
  const missing = expected.filter(s => !idx.includes(s));
  if (missing.length) { console.error('FAIL — missing exports:', missing); process.exit(1); }
  console.log('PASS — all 16 services exported from index.ts');
"

# 2. Verify database.ts shim re-exports repositories + getSupabaseAdmin
node -e "
  const shim = require('fs').readFileSync('src/lib/database.ts','utf8');
  const checks = [\"from '@/lib/repositories'\", \"getSupabaseAdmin\", \"from '@/lib/supabase/admin'\"];
  const missing = checks.filter(c => !shim.includes(c));
  if (missing.length) { console.error('FAIL — shim missing:', missing); process.exit(1); }
  console.log('PASS — database.ts shim has all re-exports');
"

# 3. Verify no repository file still imports from the old lib/database path
! grep -r "from ['\"]../../../lib/database['\"]" src/lib/repositories/ && \
  echo "PASS — no stale relative imports to lib/database" || \
  echo "FAIL — found stale imports to old lib/database"

# 4. Verify old lib/database.ts is deleted
[ ! -f lib/database.ts ] && \
  echo "PASS — lib/database.ts deleted" || \
  echo "FAIL — lib/database.ts still exists"

# 5. Verify all repository files use kebab-case naming
node -e "
  const fs = require('fs');
  const files = fs.readdirSync('src/lib/repositories');
  const bad = files.filter(f => f !== 'index.ts' && !/^[a-z]+-[a-z]+\.ts$/.test(f));
  if (bad.length) { console.error('FAIL — non-kebab-case files:', bad); process.exit(1); }
  console.log('PASS — all repository files are kebab-case');
"

# 6. Verify no console.log in repository files (only console.error/warn allowed)
! grep -n "console\.log" src/lib/repositories/*.ts && \
  echo "PASS — no console.log in repositories" || \
  echo "FAIL — found console.log (only console.error/warn allowed)"

# 7. Verify each repository file imports from canonical supabase singletons
node -e "
  const fs = require('fs');
  const files = fs.readdirSync('src/lib/repositories').filter(f => f.endsWith('.ts') && f !== 'index.ts');
  const violations = [];
  for (const f of files) {
    const content = fs.readFileSync('src/lib/repositories/' + f, 'utf8');
    if (content.includes('createClient') && content.includes('@supabase/supabase-js')) {
      violations.push(f);
    }
  }
  if (violations.length) { console.error('FAIL — direct createClient usage:', violations); process.exit(1); }
  console.log('PASS — no direct @supabase/supabase-js createClient imports');
"

# 8. Verify .keep file is removed
[ ! -f src/lib/repositories/.keep ] && \
  echo "PASS — .keep file removed" || \
  echo "FAIL — .keep file still exists"
```

### Manual smoke tests

All tests exercise the **same service methods** as before, just imported from new file locations.

- [ ] **Login flow** — visit `/login`, sign in as organisator → verifies `userService.getById()`, `userService.getWithOrganisatie()`
- [ ] **Dashboard load** — navigate to `/dashboard/organisator` → verifies `organisatieService`, `tripService.getByOrganisatieId()`
- [ ] **Trip overview** — open a trip → verifies `tripService.getWithDetails()`, `groupService.getByTripId()`
- [ ] **Pilgrim list** — open pelgrims page → verifies `pilgrimService.getByOrganisatieId()`
- [ ] **Room assignment** — open kamerindeling for a trip → verifies `roomAvailabilityService`, `roomAssignmentService`
- [ ] **Guide list** — open begeleiders page → verifies `guideService.getByOrganisatieId()`
- [ ] **Subscription page** — open abonnementen (admin) → verifies `subscriptionPlanService`, `organizationSubscriptionService`
- [ ] **Create organisator** — add new organisator → verifies `organisatorService.createWithUser()`, subscription limit checks
- [ ] **Trip settings** — edit trip settings modal → verifies `tripSettingsService.getOrCreate()`, `tripSettingsService.update()`

### What to watch for

- **Import errors at runtime** — if any dynamic `import()` path is wrong, the feature will throw when that code path is hit
- **`undefined` service methods** — if a method was accidentally dropped during extraction, calls will fail with `TypeError: X is not a function`
- **Circular dependency issues** — would show as `undefined` when accessing a service at module load time (shouldn't happen since all cross-calls are inside async methods)

---

## Follow-up Tasks (not in scope of 5C)

- **Phase 5E:** Split 3 oversized functions (`tryAssignmentStrategy`, `fetchAndMapRelatedPilgrims`, `removePilgrimWithReason`) — currently suppressed with `eslint-disable-next-line max-lines-per-function`
- **Phase 5E:** Create `booking-repository.ts` from API route queries
- **Phase 5E:** Update 48 consuming files to import from `@/lib/repositories` directly (remove dependency on `@/lib/database` shim)
- **Phase 5E:** Delete `lib/` folder entirely once all files are migrated to `src/`
