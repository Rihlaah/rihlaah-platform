# Plan: Fix Open PR Issues from @ns-rihl Review

## Context
24 open Phase-5E refactor PRs were reviewed by @ns-rihl. Issues found include 404 pages, excessive console.logs, pages that should be deleted, and ESLint warnings. This plan is designed for **4 parallel workers** with no cross-dependencies between work streams.

---

## PR-to-Worker Map

| PR | Title | Issue | Worker |
|----|-------|-------|--------|
| #48 | Extract room assignment service | CORS error on room assignment | Out of scope (Supabase config) |
| #53 | Split authUtils into focused modules | Excessive console.logs in auth flow | Worker 1 |
| #54 | Split template utils into focused modules | Excessive console.logs in booking settings | Worker 1 |
| #63 | Move UI components to src/components/ui/ | 39 ESLint warnings in UI components | Worker 3 + Worker 4 |
| #64 | Extract internal route services | Testing instruction gap (admin secret) | No fix needed |
| #65 | Move auth pages to src | ESLint warnings + /signup removal + 404 pattern | Worker 1 (signup) + Worker 2 (404) |
| #69 | Move public book pages to src | No issues reported | Worker 2 (audit for 404 pattern) |
| #70 | Move booking result pages to src | No issues reported | Worker 2 (audit for 404 pattern) |
| #71 | Move admin abonnementen pages to src | 404 Page not found | Worker 2 |
| #72 | Move admin finance page to src | 404 Page not found | Worker 2 |
| #73 | Move admin gebruikers pages to src | No issues reported | Worker 2 (audit for 404 pattern) |
| #74 | Move admin organisaties pages to src | No issues reported | Worker 2 (audit for 404 pattern) |
| #75 | Move admin statistieken page to src | No issues reported | Worker 2 (audit for 404 pattern) |
| #76 | Move organisator root page to src | No issues reported | Worker 2 (audit for 404 pattern) |
| #77 | Move organisator begeleiders pages to src | No issues reported | Worker 2 (audit for 404 pattern) |
| #78 | Move organisator remaining pages to src | No issues reported | Worker 2 (audit for 404 pattern) |
| #79 | Move organisator boekingen pages to src | No issues reported | Worker 2 (audit for 404 pattern) |
| #80 | Move organisator pelgrims pages to src | No issues reported | Worker 2 (audit for 404 pattern) |
| #81 | Move organisator reizen pages to src | No issues reported | Worker 2 (audit for 404 pattern) |
| #83 | Move public pay page to src | No issues reported | Worker 2 (audit for 404 pattern) |
| #85 | Move auth callback to src | Testing instruction gap | No fix needed |
| #86 | Move booking complete-profile to src | No issues reported | Worker 2 (audit for 404 pattern) |
| #87 | Move misc pages to src | /debug-user + /test-amadeus-schedule removal | Worker 1 |
| #103 | Split MobileBookingView into sub-components | No issues reported | -- |

---

## Work Streams (4 Workers in Parallel)

### Worker 1: Remove Unused Pages & Clean Console.logs
**Resolves:** PR #53, #54, #65 (signup removal), #87
**Branch:** `fix/5e-remove-pages-and-logs` from `develop`

**Step 1 -- Delete pages (3 commits):**
- Delete `app/(auth)/signup/page.tsx` -- users should never self-register (PR #65)
  - Commit: `fix: remove signup page`
- Delete `app/debug-user/page.tsx` -- debug page exposing user data (PR #87)
  - Commit: `fix: remove debug-user page`
- Delete `app/test-amadeus-schedule/page.tsx` -- test page (PR #87)
  - Commit: `fix: remove test-amadeus-schedule page`

**Step 2 -- Remove console.logs (4 commits, one per file):**
Remove all `console.log()` calls, keep `console.error()` and `console.warn()`.
- `app/(auth)/login/page.tsx` (~15 console.logs) -- PR #53
- `app/dashboard/page.tsx` (~25 console.logs) -- PR #53
- `app/dashboard/organisator/page.tsx` (~15 console.logs) -- PR #53
- `app/dashboard/organisator/reizen/[id]/page.tsx` (~12 console.logs) -- PR #54

**Verify:**
```bash
pnpm eslint "app/(auth)/login/page.tsx" app/dashboard/page.tsx app/dashboard/organisator/page.tsx "app/dashboard/organisator/reizen/[id]/page.tsx"
pnpm build
```

---

### Worker 2: Fix 404 Blockers
**Resolves:** PR #71, #72
**Audits:** PR #65, #69, #70, #73-#81, #83, #85, #86, #87 for same 404 pattern
**Branches:** Fix directly on each affected PR branch

**Root cause:** Next.js ignores `src/app/` when `app/` directory exists. Pages moved to `src/app/` become unreachable.

**Fix:** Revert page moves back to `app/` on each branch. Keep service extractions in `src/lib/services/`.

**On branch `refactor/5e-admin-abonnementen` (PR #71):**
- Move pages back from `src/app/dashboard/admin/abonnementen/` to `app/dashboard/admin/abonnementen/`
- Commit: `fix: keep abonnementen pages in app/ (src/app not recognized by Next.js)`

**On branch `refactor/5e-admin-finance` (PR #72):**
- Move page back from `src/app/dashboard/admin/finance/` to `app/dashboard/admin/finance/`
- Commit: `fix: keep finance page in app/ (src/app not recognized by Next.js)`

**Then audit all other page-move PRs for the same issue:**
- PR #65 (auth pages), #69 (book pages), #70 (booking result pages)
- PR #73 (admin gebruikers), #74 (admin organisaties), #75 (admin statistieken)
- PR #76 (organisator root), #77 (organisator begeleiders), #78 (organisator remaining)
- PR #79 (organisator boekingen), #80 (organisator pelgrims), #81 (organisator reizen)
- PR #83 (public pay), #85 (auth callback), #86 (booking complete-profile), #87 (misc pages)

**Verify per branch:**
```bash
pnpm build
# Navigate to the page -- should render, not 404
```

---

### Worker 3: Refactor AdminHeader + StandardModal
**Resolves:** PR #63 (partial -- AdminHeader + StandardModal ESLint warnings)
**Branch:** `refactor/5e-admin-header-modal` from `develop`

**AdminHeader.tsx** (`components/ui/AdminHeader.tsx`, 240 lines):
1. Remove unused `user` state variable and its useEffect
   - Commit: `fix: remove unused user state from AdminHeader`
2. Replace `<a href>` tags with Next.js `<Link>`
   - Commit: `refactor: replace anchor tags with Next.js Link in AdminHeader`
3. Extract nav links into `components/ui/AdminNavLinks.tsx` + re-export in `src/components/ui/`
   - Commit: `refactor: extract AdminNavLinks from AdminHeader`
4. Extract user menu dropdown into `components/ui/AdminUserMenu.tsx` + re-export in `src/components/ui/`
   - Commit: `refactor: extract AdminUserMenu from AdminHeader`

**StandardModal.tsx** (`components/ui/StandardModal.tsx`, 92 lines):
5. Simplify conditional rendering to reduce complexity from 12
   - Commit: `refactor: simplify conditional logic in StandardModal`

**Verify:**
```bash
pnpm eslint components/ui/AdminHeader.tsx components/ui/AdminNavLinks.tsx components/ui/AdminUserMenu.tsx components/ui/StandardModal.tsx
pnpm type-check
pnpm build
```

---

### Worker 4: Refactor SearchableSelect + RichTextEditor
**Resolves:** PR #63 (partial -- SearchableSelect + RichTextEditor ESLint warnings)
**Branch:** `refactor/5e-select-editor` from `develop`

**SearchableSelect.tsx** (`components/ui/SearchableSelect.tsx`, 192 lines):
1. Replace nested ternaries with named variables
   - Commit: `refactor: simplify ternary expressions in SearchableSelect`
2. Extract multi-select input with tags into `components/ui/MultiSelectInput.tsx`
   - Commit: `refactor: extract MultiSelectInput from SearchableSelect`
3. Extract dropdown list into `components/ui/SearchableDropdown.tsx`
   - Commit: `refactor: extract SearchableDropdown from SearchableSelect`

**RichTextEditor.tsx** (`components/ui/RichTextEditor.tsx`, 322 lines):
4. Extract toolbar into `components/ui/EditorToolbar.tsx`
   - Commit: `refactor: extract EditorToolbar from RichTextEditor`
5. Replace `any` type with proper TipTap `Editor` type
   - Commit: `fix: replace any type with Editor type in RichTextEditor`
6. Extract TipTap extension config into `components/ui/editor-config.ts`
   - Commit: `refactor: extract editor extension config from RichTextEditor`

**Verify:**
```bash
pnpm eslint components/ui/SearchableSelect.tsx components/ui/RichTextEditor.tsx components/ui/EditorToolbar.tsx components/ui/MultiSelectInput.tsx components/ui/SearchableDropdown.tsx
pnpm type-check
pnpm build
```

---

## Out of Scope (Document Only)
These are pre-existing bugs not caused by the refactor PRs:
- `/forgot-password` -- Edge Function returns non-2xx (broken on main + staging)
- `/reset-password` -- page renders but functionality broken
- PR #48 CORS -- code review found no issue; likely Supabase CORS config

---

## Dependency Map

```
Worker 1 (pages + logs)  ──┐
Worker 2 (404 fix)       ──┤── All independent, no conflicts
Worker 3 (AdminHeader)   ──┤   (different files, different branches)
Worker 4 (Select+Editor) ──┘
```

No worker touches files that another worker modifies. All 4 can run simultaneously.

---

## Final Verification (after all workers merge)
```bash
pnpm type-check
pnpm eslint .
pnpm prettier --check .
pnpm build
pnpm check:folders
```

UI checks:
- `/signup`, `/debug-user`, `/test-amadeus-schedule` -> 404
- `/dashboard/admin/abonnementen` -> renders
- `/dashboard/admin/finance` -> renders
- Browser console on login/dashboard -> no console.log output
- Admin header nav -> client-side navigation (no full reload)
