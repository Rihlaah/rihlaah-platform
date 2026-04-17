# PR Review Issues from @ns-rihl

Documented on 2026-04-16 from open PR comments.

---

## PR #48 — Extract room assignment service
**Issue: CORS error on room assignment page**
- Opening the room assignment page causes a CORS error
- `Access to fetch at supabase.co/rest/v1/trip_accommodations has been blocked by CORS policy`
- Also a timeout error on staging
- Blocker: cannot test this PR

## PR #53 — Split authUtils into focused modules
**Issue: Excessive console.log output**
- PR testing step says "Check browser console for any console.log output from auth modules (should be none)"
- Many console.logs remain in page.tsx files (login, dashboard, organisator dashboard)
- Examples: `Attempting login for:`, `Login successful, user:`, `Dashboard: Getting user...`, `Dashboard: Redirecting admin to admin dashboard`
- All logs come from page.tsx files, not the auth modules themselves

## PR #54 — Split template utils into focused modules
**Issue: Excessive console.log output**
- Same category as PR #53 — many logs visible in console
- Logs include: `Smart Prefill: Skipping`, `Saving booking settings - payload:`, `Raw response text:`, `Response status:`, `Room types in payload: undefined`
- Also: tiptap warning about duplicate extension names (link, underline)

## PR #63 — Move UI components to src/components/ui/
**Issue: 39 ESLint warnings**
- Running the CLI verification command gives 39 warnings (after filtering out known relaxed rules)
- Need to investigate and fix remaining warnings

## PR #64 — Extract internal route services
**Issue: Testing unclear**
- ns-rihl tested almost everything and it looks good
- Cannot figure out how to test: "Verify admin secret validation still rejects unauthorized requests"
- Not a code issue, just a testing instruction gap

## PR #65 — Move auth pages to src
**Issue 1: 4 ESLint warnings**
- First CLI verification gives 4 warnings that need to be addressed

**Issue 2: /forgot-password broken**
- Edge Function returns non-2xx status code
- Not caused by this PR (also broken on main and staging)
- Pre-existing bug that needs fixing post-refactor

**Issue 3: /signup page should not exist**
- The signup page must be removed entirely
- Users should never be able to self-register
- Users are created via: organisator creating a guide, booking process, or pilgrim import

**Issue 4: /reset-password broken**
- Page renders correctly but functionality does not work
- Known issue discovered in another PR
- Needs fixing post-refactor

## PR #71 — Move admin abonnementen pages to src
**Issue: 404 Page not found**
- The subscriptions (abonnementen) page returns 404
- Blocker: cannot test this PR at all

## PR #72 — Move admin finance page to src
**Issue: 404 Page not found**
- The finance page returns 404
- Blocker: cannot test this PR at all

## PR #85 — Move auth callback to src
**Issue: Testing unclear**
- ns-rihl doesn't know how to test beyond just logging in
- Not a code issue, just a testing instruction gap

## PR #87 — Move misc pages to src
**Issue 1: /debug-user page must be removed**
- Was a debug page that displays user data
- Security concern: exposes user data
- Must be deleted

**Issue 2: /test-amadeus-schedule page must be removed**
- Was a test page for Amadeus API calls
- Must be deleted

---

## Summary by Category

### Blockers (pages broken / 404)
| PR | Issue | Severity |
|----|-------|----------|
| #48 | CORS error on room assignment | Blocker |
| #71 | Admin abonnementen 404 | Blocker |
| #72 | Admin finance 404 | Blocker |

### Code Quality (console.log / ESLint)
| PR | Issue | Severity |
|----|-------|----------|
| #53 | Excessive console.logs in auth flow | Medium |
| #54 | Excessive console.logs in booking settings | Medium |
| #63 | 39 ESLint warnings | Medium |
| #65 | 4 ESLint warnings | Low |

### Pages to Remove
| PR | Page | Reason |
|----|------|--------|
| #65 | /signup | Users should never self-register |
| #87 | /debug-user | Debug page, exposes user data |
| #87 | /test-amadeus-schedule | Test page, not for production |

### Pre-existing Bugs (not caused by PRs)
| PR | Issue |
|----|-------|
| #65 | /forgot-password Edge Function error |
| #65 | /reset-password functionality broken |

### Testing Instruction Gaps (no code fix needed)
| PR | Issue |
|----|-------|
| #64 | Unclear how to test admin secret validation |
| #85 | Unclear how to test auth callback |