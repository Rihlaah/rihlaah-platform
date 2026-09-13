# Performance Audit — Organiser Slow Routes

> Date: 2026-05-07
> Scope: `rihlaah-platform` (Next.js 15 / React 19 / App Router) and `rihlaah-backend` (Supabase / Postgres).
> Drives a cross-repo branch (`docs/platform-speedup-audit`) on both repositories.

---

## Context

Several organiser-facing pages load slowly. Trip detail (`/dashboard/organisator/reizen/[id]`) is the worst offender, followed by pilgrim detail, the dashboard root, room-allocation, the trips list, the create-trip flow, and discount-codes.

The slowdown is **not** a single bug — it's a stack of waterfalls and missing indexes layered across four levels:

1. **Frontend** — pages are 100% client-rendered with sequential `useEffect` data-loading chains. The trip-detail page is 6 888 lines (`'use client'` at line 1, verified) and the pilgrim-detail is 2 798 lines.
2. **Repository / service layer** — `tripService.getWithDetails` does 4 sequential awaits (`rihlaah-platform/src/lib/repositories/trip-repository.ts:496-513`, verified) and most list endpoints over-fetch via `.select('*, ...nested...')`.
3. **Database** — multiple foreign keys lack backing indexes (`discount_codes.organisatie_id`, both `discount_code_trips` FKs, `trips.organisatie_id` standalone — verified absent in `rihlaah-backend/supabase/migrations/20240101_initial_schema.sql`). `idx_users_org_auth` has the wrong column order for the RLS access pattern.
4. **RLS** — every organiser policy (8 tables) duplicates the same `EXISTS (SELECT 1 FROM users …)` subquery, none of them call a `STABLE` helper, and `get_my_pilgrim_id()` is implicitly `VOLATILE` (re-runs per row).

---

## Executive Summary

### Top 10 bottlenecks (ranked by impact)

| # | Where | What | Severity |
|---|-------|------|----------|
| 1 | `rihlaah-platform/src/app/dashboard/organisator/pelgrims/[id]/page.tsx:2014-2109` | 2 sequential awaits for auth + 5 sequential awaits for related data + 1 for the pilgrim itself = **8 round-trips** chained on first paint | Critical |
| 2 | `rihlaah-platform/src/lib/repositories/trip-repository.ts:496-513` (`getWithDetails`) | 4 sequential awaits at the outer level; each await can be hundreds of ms on cold cache. Drives the slowest page (`reizen/[id]`) | Critical |
| 3 | `rihlaah-platform/src/lib/services/trip/trip-room-occupancy-service.ts:137-181` | Per-accommodation 2-step waterfall (`room_availability` → `room_assignments`) inside `Promise.all`, so 1 + 2N round-trips for the room tab | Critical |
| 4 | `discount_codes.organisatie_id` FK | No index. RLS policy `Users beheren codes van eigen organisatie` does an `EXISTS` against `users`, then row-evaluates each `discount_codes` row → seq-scan on every load | High |
| 5 | `discount_code_trips.discount_code_id` and `.trip_id` | Junction table with **zero** indexes — every join, cascade, and RLS check is a seq-scan | High |
| 6 | `trips.organisatie_id` | Only indexed in composite `(reiscode, organisatie_id)` and `(slug, organisatie_id)`. A bare `WHERE organisatie_id = ?` query (the most common pattern) cannot use either | High |
| 7 | `rihlaah-platform/src/app/dashboard/organisator/page.tsx:520-522` | `loadTrips → fetchWeatherData → loadAlerts` awaited sequentially instead of `Promise.all` | High |
| 8 | `idx_users_org_auth` column order | Indexed as `(organisatie_id, auth_user_id)`; RLS filters by `auth_user_id` first → composite is unusable for that direction | High |
| 9 | `getByOrganizationId` over-fetch (`rihlaah-platform/src/lib/repositories/trip-repository.ts:328-337`) | List view selects `*, begeleider:guides(...), trip_pilgrims(id), groups(id), trip_accommodations(id, city, check_in_date, check_out_date)`. UI renders only counts and the guide name | Medium |
| 10 | All 7 slow pages are `'use client'` at the root | No RSC, no streaming, no `loading.tsx` for the heavy areas. The browser does the auth round-trip *before* it can even start fetching data | Medium |

### Biggest wins (ROI ranking)

1. **One RPC for the trip-detail page (`get_trip_detail_complete(trip_id)`)** → 10–12 round-trips collapse to 1. Likely 2–3 s saved on the slowest page.
2. **`Promise.all` the dashboard, pilgrim-detail, and discount-codes data loads** → 30 lines of code, ~40 % of latency on each page gone.
3. **Add 4 missing FK indexes + reorder `idx_users_org_auth`** → instant RLS speed-up across every org-scoped read.
4. **Wrap the duplicated organiser RLS subquery in a `STABLE` SECURITY DEFINER function** → Postgres can memoise; per-row cost drops to a single function call.
5. **Trim `getByOrganizationId` to the columns the trips list actually renders** → cuts payload ~70 % and lets Postgres serve from index-only scans.

### Quick wins vs. deep refactors

- **Same-day fixes** (≤30 LOC each): parallelise the awaits on dashboard / pilgrim-detail / discount-codes / kamerindeling; add the 4 missing FK indexes; mark `is_admin`, `is_organisator`, `get_my_pilgrim_id` as `STABLE`.
- **1–3 day fixes**: introduce 3 RPCs (`get_trip_detail_complete`, `get_pilgrim_detail_complete`, `get_organizer_dashboard_stats`); reduce over-fetching; drop duplicate index `idx_room_assignments_room_avail_id`; reorder `idx_users_org_auth`.
- **Medium refactors**: split the 6 888-line trip-detail page into route segments + Server Components; convert the 2 798-line pilgrim-detail page; add server-side pagination.
- **Long-term**: materialised views for org dashboard counts; consolidate organiser RLS into a helper function; finish the `lib/database.ts` god-file split (already in progress).

---

## Route-by-Route Analysis

### 1. `/dashboard/organisator/reizen/[id]` — THE SLOWEST PAGE

**File**: `rihlaah-platform/src/app/dashboard/organisator/reizen/[id]/page.tsx` (6 888 lines, `'use client'`)

**Request flow**:
1. Browser auth: `supabase.auth.getUser()` → `userService.getById(authUser.id)` (sequential)
2. `tripService.getWithDetails(tripId)` — `rihlaah-platform/src/lib/repositories/trip-repository.ts:496-513`:
   - `await fetchTripDetails(tripId)` — `trips` + `begeleider:guides(...)` join
   - `await fetchTripRelatedData(tripId)` — *internally* `Promise.all` on flights/accommodations/transport/trip_pilgrims (line 177–221) ✓ good, but the outer `await` chain is sequential
   - `await groupService.getByTripId(tripId)`
   - `await buildPilgrimsWithGroups(tripId, tripPilgrims)` — additional `group_pilgrims` query *after* pilgrims load
3. After mount, three more API calls fire from `useEffect` (line 1039-1046), again sequentially:
   - `GET /api/trips/[tripId]/room-occupancy` — 1 + 2N queries (per-accommodation waterfall, see route 3)
   - `GET /api/trips/[tripId]/medical-needs` — re-fetches `trip_pilgrims` already loaded
   - `GET /api/trips/[tripId]/schedule`
4. When the booking tab is opened, `loadBookingSettings` (line 822-831) loops `for (accommodation of accommodations) { await roomTypeCountsService.getByAccommodationId(...) }` — N round-trips, sequential

**Estimated total round-trips on first paint**: ~10–12.

**Bottlenecks**:
- **Critical**: outer waterfall in `getWithDetails` — convert to a single RPC (`get_trip_detail_complete`) returning JSONB.
- **Critical**: room-occupancy / medical-needs / schedule all run *after* the page is interactive and re-render the tabs. Wrap them in `Suspense` per tab and don't fetch unless the tab is active.
- **High**: `medical-needs` is a duplicate fetch — pilgrims are already in memory from `getWithDetails`.
- **High**: 6 888-line client component → enormous JS bundle for a single route. Split into route segments.

**Recommended fixes** (priority order):
1. Add Postgres function `get_trip_detail_complete(trip_id uuid) RETURNS jsonb` returning the trip + flights + accommodations + transport + pilgrims (with their groups) in one query. Wire through a new `tripService.getWithDetailsRpc`.
2. Replace the three post-mount `useEffect` fetches with a server route handler + `revalidate` per `tripId`.
3. Extract booking, statistics, schedule, and room-allocation tabs into route segments with their own `loading.tsx`.

---

### 2. `/dashboard/organisator/pelgrims/[id]`

**File**: `rihlaah-platform/src/app/dashboard/organisator/pelgrims/[id]/page.tsx` (2 798 lines, `'use client'`)

**Request flow** (verified at lines 2011–2109):
1. `useEffect #1` (line 2011) — 2 sequential awaits: `supabase.auth.getUser()` → `userService.getById(authUser.id)`
2. `loadPilgrim` (line 2098) — `await pilgrimService.getById(pilgrimId)`, then `await loadPilgrimUserData(...)`, then `await loadPilgrimRelatedData(...)` — 3 chained awaits
3. `loadPilgrimRelatedData` (line 2061-2096) — **5 sequential awaits**: `getBookingsByPilgrimId`, `getTripsByPilgrimId`, `getDocumentsByPilgrimId`, `getRelatedPilgrims`, `getNotesByPilgrimId`

**Total round-trips on first paint**: 8–10.

**Bottlenecks**:
- **Critical**: `loadPilgrimRelatedData` is the textbook waterfall — all 5 calls are independent.
- **High**: `getRelatedPilgrims` itself does N+1 risk — fetches `booking_pilgrims`, then for each booking fetches related pilgrims.
- **Medium**: every mutation re-fetches the entire related list instead of optimistically updating local state.

**Recommended fixes**:
1. **Same-day**: replace the 5 awaits with `Promise.all([...])`. Expected savings: 200–400 ms.
2. **Short-term**: introduce `get_pilgrim_detail_complete(pilgrim_id uuid)` RPC returning all 6 entities in one call. Expected savings: an additional 200–400 ms.
3. **Medium-term**: switch mutations to optimistic updates.

---

### 3. Accommodation / Room-allocation tab — `kamerindeling/[accommodationId]`

**Files**:
- `rihlaah-platform/src/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-room-management.ts:152-200`
- `rihlaah-platform/src/lib/services/trip/trip-room-occupancy-service.ts:94-181`
- `rihlaah-platform/src/app/api/trips/[tripId]/room-occupancy/route.ts:15`

**Request flow**:
1. `fetchEnrichedRoomData(accommodationId, tripId)` — `roomAvailabilityService.getByAccommodationId(...)` await, then `supabase.from('trip_pilgrims').select(...)` await — sequential.
2. The `/room-occupancy` API loops through accommodations and for each fetches rooms then assignments. Inner two awaits are sequential per accommodation.
3. JS-side counting in `buildRoomTypeMap` (line 94-99) does `assignments.filter(a => a.room_availability_id === room.id).length` — O(rooms × assignments).

**Bottlenecks**:
- **Critical**: 1 + 2N round-trips for an accommodation list. With 5 accommodations and 50 rooms each, ~11 queries to render one tab.
- **High**: aggregation done in JS instead of SQL — should be a single CTE returning rooms with their assignment counts.

**Recommended fix**: one RPC `get_accommodation_occupancy(trip_id uuid)` returning accommodations + rooms + per-room assignment counts pre-joined. Replace the JS `buildRoomTypeMap` with the RPC result.

---

### 4. `/dashboard/organisator/` (organiser dashboard root)

**File**: `rihlaah-platform/src/app/dashboard/organisator/page.tsx` (613 lines, `'use client'`)

**Request flow** (lines 520-522):

```
await loadTrips(orgId);
await fetchWeatherData();
await loadAlerts(orgId);
```

**Bottlenecks**:
- **High**: three independent calls awaited sequentially.
- **High**: `loadAlerts` uses `count: 'exact'` on `org_alerts` — expensive on large alert tables.
- **Medium**: `loadTrips` calls `getByOrganizationId` which over-fetches (full nested relations).
- **Medium**: client-side filtering of "active" / "upcoming" trips. Should be a server-side filter or an aggregate RPC.

**Recommended fixes**:
1. `Promise.all([loadTrips(orgId), fetchWeatherData(), loadAlerts(orgId)])` — 5-line change.
2. Replace `count: 'exact'` with `count: 'estimated'` for the dashboard badge.
3. Add `get_organizer_dashboard_stats(org_id uuid)` RPC.

---

### 5. `/dashboard/organisator/reizen` — trips list

**File**: `rihlaah-platform/src/app/dashboard/organisator/reizen/page.tsx` (456 lines, `'use client'`)

**Request flow**:
1. `supabase.auth.getUser()` → `userService.getById` (sequential)
2. `tripService.getByOrganizationId(orgId)` — single fetch with massive nested relations (`trip-repository.ts:328-337`)
3. Filtering and sorting client-side on every keystroke (no debounce, no memoisation)

**Bottlenecks**:
- **High**: over-fetch — selects the full trip plus `trip_pilgrims(id)`, `groups(id)`, `trip_accommodations(id, city, check_in_date, check_out_date)`. The list view renders only counts.
- **High**: `trips.organisatie_id` is **not** standalone-indexed. Composite `(reiscode, organisatie_id)` and `(slug, organisatie_id)` cannot serve a query that filters only by `organisatie_id`.
- **Medium**: no pagination — all trips ship to the browser.
- **Low**: search filter has no debounce.

**Recommended fixes**:
1. `CREATE INDEX idx_trips_organisatie_id ON trips(organisatie_id);`
2. Trim `getByOrganizationId` to: `id, trip_name, start_date, end_date, status, lead_guide_id, begeleider:guides(id, voornaam, achternaam)` plus a separate counts RPC.
3. Add server-side pagination via `.range()` once trip counts grow above ~100 per org.

---

### 6. Create-new-trip flow

**File**: `rihlaah-platform/src/app/dashboard/organisator/reizen/nieuw/page.tsx` (≥1 000 lines)

**Bottlenecks**:
- **High**: `checkTripLimit` is called twice — once in the UI before navigating (`tripService.getActiveTripsCount` + `/api/subscription-plans/limits`) and again inside `tripService.create` (line 368 of trip-repository.ts).
- **Medium**: subscription limits live behind a separate HTTP route — should be cached in the user/org session payload.
- **Medium**: trip insertion + initial accommodations / flights / transport are issued as separate operations; should be one transactional RPC `rpc_create_trip_with_components`.

**Recommended fix**: one RPC for the whole creation, and remove the duplicate count check.

---

### 7. `/dashboard/organisator/boekingen/kortingscodes`

**Files**:
- `rihlaah-platform/src/app/dashboard/organisator/boekingen/kortingscodes/page.tsx` (350 lines, `'use client'`, sequential awaits at 212-269)
- `rihlaah-platform/src/lib/services/discount/discount-code-fetcher.ts:30-34`

**Bottlenecks**:
- **High**: sequential `getDiscountCodes(orgId)` then `tripService.getByOrganizationId(orgId)`.
- **High**: `discount_codes.organisatie_id` and both `discount_code_trips` FKs are unindexed. Every read is a seq-scan that the RLS policy then walks row-by-row.
- **Medium**: over-fetch — `.select('*, discount_code_trips(trip_id, trips(...)))` expands the full trip object per discount code.

**Recommended fixes**:
1. `Promise.all([getDiscountCodes(orgId), tripService.getByOrganizationId(orgId)])`.
2. Add the three missing indexes (see Database Findings).
3. Trim the nested select to `discount_code_trips(trip_id, trips(id, trip_name))`.

---

## Frontend Findings

### Architectural

- **All seven slow pages are `'use client'` from line 1**. Verified for `reizen/[id]`, `pelgrims/[id]`, `dashboard/organisator/page.tsx`. There is no `loading.tsx`, no Suspense streaming, and no Server Component opportunity for the static parts (header chrome, breadcrumbs, navigation).
- **No React Query / SWR**. Every component owns its own state and `useEffect`. No query deduplication, stale-while-revalidate, or background refresh. Repeated visits re-fetch from scratch.
- **No `revalidate`, `unstable_cache`, or `Cache-Control` headers on the API routes** (`/api/trips/[tripId]/room-occupancy`, `/api/trips/[tripId]/medical-needs`, `/api/trips/[tripId]/schedule`).

### Specific patterns

- **Sequential awaits that should be `Promise.all`** (4 confirmed call sites):
  - `rihlaah-platform/src/app/dashboard/organisator/page.tsx:520-522`
  - `rihlaah-platform/src/app/dashboard/organisator/pelgrims/[id]/page.tsx:2061-2096`
  - `rihlaah-platform/src/app/dashboard/organisator/boekingen/kortingscodes/page.tsx:221-227`
  - `rihlaah-platform/src/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-room-management.ts:152-200`
- **Sequential awaits in repository code**:
  - `rihlaah-platform/src/lib/repositories/trip-repository.ts:496-513` — outer `getWithDetails`.
  - `rihlaah-platform/src/lib/services/trip/trip-room-occupancy-service.ts:137-161` — per-accommodation availability + assignments.
  - `rihlaah-platform/src/lib/repositories/trip-repository.ts:226-254` — `buildPilgrimsWithGroups` chains an extra `group_pilgrims` query *after* pilgrims load.
- **Client-side N×M loops**:
  - `rihlaah-platform/src/lib/services/trip/trip-room-occupancy-service.ts:94-99` — `assignments.filter()` per room.
  - `rihlaah-platform/src/app/dashboard/organisator/reizen/[id]/page.tsx` (booking tab) — `for (const accommodation of accommodations) { await roomTypeCountsService.getByAccommodationId(...) }`.
- **No pagination**: trips list, pilgrim bookings, pilgrim trips, pilgrim documents, pilgrim notes, and the discount-codes list all fetch everything.
- **Duplicate fetches**: `trip.pilgrims` is loaded by `getWithDetails` and re-fetched by `medical-needs` and again inside booking-stats.
- **Over-fetching `select('*')`**: confirmed at `trip-repository.ts:328`, `discount-code-fetcher.ts:32`, `pilgrim-repository.ts:616-629` and `pilgrim-repository.ts:665-714`.
- **God components**: `reizen/[id]/page.tsx` is 6 888 lines and `pelgrims/[id]/page.tsx` is 2 798 lines — both 100 % client.
- **No use of `next/dynamic`** for the heavy tabs (room allocation, statistics, schedule).

---

## Backend Findings

### Architectural

- **The frontend talks to Supabase directly via `supabase-js` from the browser.** Edge functions are scarce in organiser flows. The only RPC actually used is `update_pilgrim_status_for_user` (`rihlaah-platform/src/lib/repositories/trip-repository.ts:282`). Everything else is `.from(...).select(...)` from the client, gated by RLS.
- **No server-side caching anywhere** — no Redis, no KV, no `Cache-Control`, no Next.js `unstable_cache`. Each navigation re-runs every query.
- **`db.pooler.enabled = false` in `rihlaah-backend/supabase/config.toml`** — connection pooling is off.

### Specific patterns

- **Auth/session redundancy**: every page calls `supabase.auth.getUser()` then `userService.getById(authUser.id)` — twice per page. Pilgrim-detail does it once in `useEffect #1` and again implicitly inside `getAuthenticatedOrganizer()` in service helpers.
- **`getByOrganizationId` over-fetch** (`rihlaah-platform/src/lib/repositories/trip-repository.ts:328-337`): the list query selects nested arrays only used for `.length`. Replace with a single counts query.
- **No bulk RPC for room assignments** — each assignment is a separate insert from the UI.
- **No bulk RPC for trip creation** — the page issues N separate inserts for accommodations / flights / transport after the trip row is created.
- **`update_pilgrim_status_for_user` is the only RPC** the codebase calls. The schema *defines* `rpc_create_booking_with_pilgrims`, `rpc_complete_booking_with_pilgrims`, `rpc_create_invoice`, `rpc_check_and_update_booking_payment_status` — these are presumably called from the public booking flow but not from the organiser views.

### Edge function & Supabase config

- The organiser slow paths don't go through edge functions — they hit Postgres via PostgREST under RLS. So edge cold-start is not the dominant cost; **RLS policy evaluation** is.
- `[edge_runtime]` is on Deno 2 — fine.
- `[api] max_rows = 1000` — fine for now.
- `[db.pooler] enabled = false` — turn on transaction pooling once concurrent load grows.
- Confirm the Supabase project region matches the Vercel deployment region (a single round-trip across the Atlantic adds ~80 ms × number of awaits).

---

## Database Findings

### Missing indexes (verified absent from `rihlaah-backend/supabase/migrations/20240101_initial_schema.sql`)

```sql
-- 1. discount_codes.organisatie_id — RLS scans this table per query
CREATE INDEX idx_discount_codes_organisatie_id
  ON discount_codes(organisatie_id);

-- 2. discount_code_trips.discount_code_id — junction FK
CREATE INDEX idx_discount_code_trips_discount_code_id
  ON discount_code_trips(discount_code_id);

-- 3. discount_code_trips.trip_id — junction FK
CREATE INDEX idx_discount_code_trips_trip_id
  ON discount_code_trips(trip_id);

-- 4. trips.organisatie_id — bare org filter is a seq-scan today
CREATE INDEX idx_trips_organisatie_id
  ON trips(organisatie_id);

-- 5. room_assignments.assigned_by — audit/listing FK
CREATE INDEX idx_room_assignments_assigned_by
  ON room_assignments(assigned_by);
```

### Index column-order fixes

```sql
-- Wrong order today: (organisatie_id, auth_user_id) — verified at
-- rihlaah-backend/supabase/migrations/20240101_initial_schema.sql:6642
-- RLS filters by auth_user_id first; the existing composite is unusable.
DROP INDEX idx_users_org_auth;
CREATE INDEX idx_users_auth_org
  ON users(auth_user_id, organisatie_id);
```

### Duplicate / unused indexes

```sql
DROP INDEX idx_room_assignments_room_avail_id;          -- duplicate of idx_room_assignments_room_availability_id
DROP INDEX idx_room_availability_room_number;           -- column never queried alone
```

### Schema-level issues

- **Wide JSONB columns selected in list endpoints**: `bookings.room_selection`, `bookings.extras_selection`, `bookings.travelers_selection` are all selected by list views. TOAST overhead grows with row count. Defer them to detail endpoints.
- **No partial indexes on hot filters**: `is_active = true` on `discount_codes` (most reads filter on it) and `status = 'actief'` on `trips` would benefit from partial indexes if the inactive populations are large.
- **Denormalised counts on trips** (`pelgrims_count`, `groepen_count`) — already present, but with no test coverage that the trigger keeps them accurate. Verify before relying on them in the dashboard RPC.

### Materialised view candidates

- `org_dashboard_stats(organisatie_id)` — for the dashboard root: total active trips, upcoming trips, alert counts, last 30-day bookings. Refreshable nightly or on booking-INSERT triggers.
- `discount_code_usage_summary(discount_code_id)` — used_count, remaining_uses, last_used. The booking flow currently revalidates this from raw bookings.

---

## RLS Policy Findings

### High-impact issues

1. **Duplicated organiser subquery**. The same `EXISTS (SELECT 1 FROM users WHERE auth_user_id = auth.uid() AND role && ARRAY['organisator'] AND status = 'active' AND users.organisatie_id = <table>.organisatie_id)` block is copy-pasted into ~8 policies (trips, pilgrims, bookings, accommodations, room_availability, etc.). Postgres does not memoise across policies; each read scans `users` independently.

   **Fix** — extract a single SQL function and use it everywhere:

   ```sql
   CREATE OR REPLACE FUNCTION public.is_organisator_for_org(org_id uuid)
   RETURNS boolean
   LANGUAGE sql STABLE SECURITY DEFINER AS $$
     SELECT EXISTS (
       SELECT 1 FROM public.users
       WHERE auth_user_id = (SELECT auth.uid())
         AND role && ARRAY['organisator']
         AND status = 'active'
         AND organisatie_id = org_id
     );
   $$;
   ```

2. **`get_my_pilgrim_id()` is implicitly VOLATILE** (`rihlaah-backend/supabase/migrations/20240101_initial_schema.sql:594-604`, `LANGUAGE plpgsql` without `STABLE`). Postgres re-executes it per row when used in an RLS policy. Convert:

   ```sql
   CREATE OR REPLACE FUNCTION public.get_my_pilgrim_id()
   RETURNS uuid
   LANGUAGE sql STABLE SECURITY DEFINER AS $$
     SELECT id FROM public.pilgrims
     WHERE auth_user_id = (SELECT auth.uid())
     LIMIT 1;
   $$;
   ```

3. **`is_admin()` and `is_organisator()` are also implicit VOLATILE**. Mark `STABLE`.

4. **Bare `auth.uid()` in policies**. Wrap with `(SELECT auth.uid())` so Postgres treats it as a stable initplan instead of a per-row function call.

5. **Unindexed RLS subquery target on `discount_codes`**. The policy `Users beheren codes van eigen organisatie` does `organisatie_id IN (SELECT u.organisatie_id FROM users u WHERE u.auth_user_id = auth.uid())`. Without `idx_discount_codes_organisatie_id` (now being added) the EXISTS check forces a seq-scan.

---

## Optimization Roadmap

> Each bullet is sized to be one atomic commit per `feature-development.md`.

### Immediate (same day, ≤ 30 LOC each)

1. `fix(dashboard): parallelise loadTrips/fetchWeather/loadAlerts` — `rihlaah-platform/src/app/dashboard/organisator/page.tsx:520-522`.
2. `fix(pelgrims): parallelise related-data fetches` — `rihlaah-platform/src/app/dashboard/organisator/pelgrims/[id]/page.tsx:2061-2096`.
3. `fix(kortingscodes): parallelise discount codes + trips` — `rihlaah-platform/src/app/dashboard/organisator/boekingen/kortingscodes/page.tsx:221-227`.
4. `fix(kamerindeling): parallelise room + bookings query` — `rihlaah-platform/src/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-room-management.ts:152-200`.
5. `db: index discount_codes.organisatie_id`.
6. `db: index discount_code_trips FKs`.
7. `db: index trips.organisatie_id`.
8. `db: index room_assignments.assigned_by`.
9. `db: drop duplicate room_assignments index`.
10. `db: mark is_admin / is_organisator / get_my_pilgrim_id STABLE`.

### Short-term (1–3 days)

11. `db: reorder idx_users_org_auth to (auth_user_id, organisatie_id)` — concurrent rebuild + drop old.
12. `db: add is_organisator_for_org(org_id) helper`.
13. `db: rewrite organiser RLS policies to use is_organisator_for_org` — one commit per table.
14. `feat(api): add get_trip_detail_complete RPC`.
15. `feat(repo): tripService.getWithDetailsRpc using new RPC`.
16. `refactor(reizen-detail): consume getWithDetailsRpc`.
17. `feat(api): add get_pilgrim_detail_complete RPC`.
18. `refactor(pilgrim-detail): consume new RPC`.
19. `feat(api): add get_organizer_dashboard_stats RPC`.
20. `refactor(dashboard): consume dashboard stats RPC`.
21. `perf(repo): trim getByOrganizationId column list`.
22. `perf(api): cache /api/trips/[id]/room-occupancy with revalidate=60`.

### Medium-term (1–3 weeks)

23. Split `reizen/[id]/page.tsx` (6 888 lines) into route segments: header (RSC), each tab as its own segment with `loading.tsx`. Aim for client bundles per segment under 300 lines.
24. Split `pelgrims/[id]/page.tsx` (2 798 lines) similarly.
25. Add server-side pagination to `getByOrganizationId` and `getBookingsByPilgrimId`.
26. Introduce a query layer (TanStack Query) for the organiser dashboard.
27. Add `next/dynamic` for the heaviest tabs — booking statistics, schedule, drag-drop room allocation.
28. Bundle analyzer pass — run `next build` with `@next/bundle-analyzer`.

### Long-term (architecture)

29. Materialised view `org_dashboard_stats` refreshed by trigger on `bookings` insert/update.
30. Convert `rpc_create_booking_with_pilgrims` per-row inserts to set-based `INSERT ... SELECT FROM unnest(...)`.
31. Enable `[db.pooler] enabled = true` in `rihlaah-backend/supabase/config.toml`.
32. Continue the `lib/database.ts` god-file split (in progress per platform `CLAUDE.md`).

---

## Performance Score

Estimates from static analysis; real numbers should be measured with Lighthouse + `next build` + `EXPLAIN ANALYZE`.

| Route | Current TTI estimate (warm cache, slow 4G) | After Immediate + Short-term | After Medium-term |
|-------|--------------------------------------------|------------------------------|-------------------|
| `reizen/[id]` | 4–7 s | 1.0–1.5 s | 0.6–0.9 s |
| `pelgrims/[id]` | 2.5–4 s | 0.7–1.0 s | 0.4–0.6 s |
| `dashboard/organisator` | 2–3 s | 0.6–0.9 s | 0.4–0.6 s |
| `reizen` (list) | 1.5–2.5 s | 0.6–0.8 s | 0.3–0.5 s |
| `kamerindeling/[id]` | 1.5–2 s | 0.6–0.8 s | 0.3–0.5 s |
| `boekingen/kortingscodes` | 1.0–1.5 s | 0.5–0.7 s | 0.3–0.5 s |
| `reizen/nieuw` (submit) | 1.5–2.5 s | 0.7–1.0 s | 0.5–0.7 s |

Roughly **60–75 % latency reduction** by the end of short-term work; another 20–30 % from the medium-term split.

---

## Critical Files

Frontend (`rihlaah-platform`):
- `src/app/dashboard/organisator/page.tsx`
- `src/app/dashboard/organisator/reizen/page.tsx`
- `src/app/dashboard/organisator/reizen/[id]/page.tsx`
- `src/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-room-management.ts`
- `src/app/dashboard/organisator/pelgrims/[id]/page.tsx`
- `src/app/dashboard/organisator/boekingen/kortingscodes/page.tsx`
- `src/app/api/trips/[tripId]/room-occupancy/route.ts`
- `src/app/api/trips/[tripId]/medical-needs/route.ts`
- `src/app/api/trips/[tripId]/schedule/route.ts`

Repository / service (`rihlaah-platform`):
- `src/lib/repositories/trip-repository.ts`
- `src/lib/repositories/pilgrim-repository.ts`
- `src/lib/services/trip/trip-room-occupancy-service.ts`
- `src/lib/services/discount/discount-code-fetcher.ts`

Database / RLS (`rihlaah-backend`):
- `supabase/migrations/` (new migrations to add)
- `supabase/config.toml` (pooler toggle, long-term)

---

## Verification

After applying the immediate + short-term batch:

1. **EXPLAIN ANALYZE** the trip-list and trip-detail RLS-bound queries. Confirm `Index Scan using idx_trips_organisatie_id` and `Index Scan using idx_users_auth_org` appear in the plan, not `Seq Scan`.
2. **Lighthouse** the seven slow routes from a cold cache on a throttled 4G profile. Record TTI before and after.
3. **Network tab**: open `reizen/[id]` and confirm a single `/rpc/get_trip_detail_complete` call replaces the chain of 4 supabase reads + 3 API routes.
4. **`next build` bundle output**: per-route JS for `reizen/[id]` and `pelgrims/[id]` should drop sharply once the medium-term split happens. Use `@next/bundle-analyzer`.
5. **pgbench** (or a manual concurrent-load script): run 50 concurrent `SELECT * FROM trips WHERE organisatie_id = ?` queries. With pooling enabled and the new index, p95 should be under 50 ms.
6. **Spot-check RLS**: `SET LOCAL role authenticated; SET LOCAL request.jwt.claim.sub = '<uuid>'; EXPLAIN SELECT * FROM trips WHERE organisatie_id = '<org>';` — confirm policies use `is_organisator_for_org` (one InitPlan execution) instead of repeating the `EXISTS` per row.

---

## Notes

- Numbers in this audit are conservative and only count **independent** network round-trips on the cold path.
- The platform is mid-refactor (per `rihlaah-platform/CLAUDE.md`, "lib/database.ts → 7500+ lines, being split into repositories/"). The Phase-5 architecture refactor is queued. The performance fixes above should land *during* that refactor — they are aligned with the same direction.
- Nothing in this plan changes user-visible behaviour. All fixes are equivalence-preserving except for two: (a) `count: 'estimated'` on dashboard alerts and (b) deferred per-tab data loads (visible as a brief skeleton on first tab activation, which is the intended UX).
