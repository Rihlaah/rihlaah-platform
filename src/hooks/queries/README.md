# Query hooks (TanStack Query)

One file per entity domain, named `use{Entity}.ts`, containing that entity's
query hooks **and** mutation hooks. All keys come from the factory in
`src/lib/query-keys.ts` — never write an inline key array. A narrower read at
an existing scope may extend a factory key with literal leaf segments via
spread (`[...queryKeys.rooms.byAccommodation(id), 'availability'] as const`)
so root/prefix invalidation still matches; never construct a key from scratch.

## Conventions

1. **Wrap, don't reimplement.** `queryFn` calls the existing service function
   (`tripService.getById(...)`), API route (`fetch('/api/...')`), or edge
   function — exactly the call the page made before. No data-layer changes.
2. **Stale-time tier per query** (`staleTimes` in `src/lib/query-keys.ts`):
   `session`/`static` 5 min, `standard` 60 s (provider default), `volatile`
   30 s + `refetchOnMount: 'always'`. Volatile = anything also written
   server-side: alerts, bookings lists, payments, statistics, room occupancy.
3. **`enabled` guards replace effect ordering.** Queries that need the user or
   org id use `enabled: !!organizationId` instead of nested `useEffect`s.
4. **Paginated/searched lists** put `{ search, page, ... }` in the key and use
   `placeholderData: keepPreviousData`.
5. **Mutations invalidate coarse, at entity roots** (table below). A missed
   invalidation is a correctness bug; an extra one is a cheap refetch. Never
   use `setQueryData` patches in this codebase (no optimistic updates).
6. **Redirect/role logic stays in pages.** `useCurrentUser()` only caches the
   auth waterfall; it never navigates.
7. **Multi-step orchestrations** (e.g. create-auth-user → create-pilgrim →
   upload-photo with client-side rollback) keep their existing handler in the
   page and call `queryClient.invalidateQueries` with factory keys after
   success. Single-call mutations always use the entity mutation hooks.

## Mutation → invalidation map

`inv(key)` = `queryClient.invalidateQueries({ queryKey: key })`. Roots
invalidate everything beneath them.

| Mutation                                                 | Invalidate                                                                               |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Trip create                                              | `trips.list(org)`, `trips.activeCount(org)`, `plans.limits(org)`                         |
| Trip update (incl. flights/accommodations/transport)     | `trips.detail(id)`, `trips.list(org)`; accommodation changes also `rooms.root`           |
| Trip delete                                              | `trips.root`, `groups.byTrip(id)`, `rooms.root`, `bookings.root`, `pilgrims.root`        |
| Trip settings save                                       | `settings.trip(org)`                                                                     |
| Schedule create/update/delete                            | `trips.schedule(tripId)`, `alerts.root` (server creates notifications)                   |
| Refresh groups                                           | `groups.byTrip(tripId)`, `trips.detail(tripId)`                                          |
| Group create/update/delete                               | `groups.byTrip(tripId)`, `trips.detail(tripId)`                                          |
| Group pilgrim assign/remove/move                         | `groups.byTrip(tripId)`, `trips.detail(tripId)`, `pilgrims.detail(pilgrimId)`            |
| Room counts/availability/assignments (incl. auto-assign) | `rooms.byAccommodation(accId)`, `trips.occupancy(tripId)`                                |
| Booking note create/update/delete                        | `bookings.notes(bookingId)` or `pilgrims.notes(pilgrimId)`                               |
| Payment create / booking cancel (edge functions)         | `bookings.root`, `rooms.root`, `trips.detail(tripId)`, `pilgrims.root`, `alerts.root`    |
| Booking CSV import                                       | `bookings.root`, `pilgrims.root`, `trips.root`, `groups.root`, `alerts.root`             |
| Pilgrim CSV import                                       | `pilgrims.root`, `trips.root`, `groups.root`                                             |
| Pilgrim create/update                                    | `pilgrims.root` (detail + list)                                                          |
| Pilgrim delete                                           | `pilgrims.root`, `rooms.root`, `trips.root`                                              |
| Pilgrim documents/notes/relationships/status             | matching `pilgrims.*(id)` sub-key; status also `pilgrims.root`                           |
| Guide create/update/delete/documents/photo               | `guides.root`; delete also `groups.root`, `adminUsers.root`                              |
| Organization update                                      | `organizations.detail(orgId)`, `organizations.list()`, `session.root`                    |
| Organization create/delete (admin)                       | `organizations.root`, `organizers.byOrganization(orgId)`, `subscriptions.root`           |
| Organizer create/update/delete                           | `organizers.byOrganization(orgId)`, `organizations.detail(orgId)`, `plans.limits(orgId)` |
| Admin user update/delete                                 | `adminUsers.root`; role changes also `guides.root`, `organizers.root`                    |
| Subscription create/update/cancel                        | `subscriptions.root`, `plans.limits`, `organizations.root` (status cascades)             |
| Plan create/update/delete                                | `plans.root`, `subscriptions.root`                                                       |
| Discount code create/update/delete                       | `discountCodes.list(org)`                                                                |
| Alert / feedback resolve                                 | `alerts.root`, `feedback.root` (same `org_alerts` table)                                 |
| Invoice status update                                    | `stats.adminFinance()`                                                                   |
| Profile update / photo                                   | `session.root`, `adminUsers.detail(id)`                                                  |
| Org booking settings / branding upload                   | `settings.orgBooking(org)`                                                               |

## What invalidation cannot catch

Public booking flow, Stripe webhooks, cron jobs, and edge functions write to
the database outside this app's QueryClient. Queries over that data
(bookings, alerts, statistics, occupancy) MUST use the `volatile` tier —
that is the freshness mechanism, not invalidation.
