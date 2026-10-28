# rihlaah-platform

The web app Rihlaah's customers use: the organization dashboard for managing
trips, bookings and pilgrims, plus the public booking flow their own travellers
go through.

**Stack:** Next.js 15 (App Router, Turbopack) · pnpm · Supabase

## Environments

Each branch is bound to its own hosts and its own Supabase project.

| Environment          | Branch    | App                             | Booking flow                     | Supabase               |
| -------------------- | --------- | ------------------------------- | -------------------------------- | ---------------------- |
| Develop (test)       | `develop` | https://test.app.rihlaah.com    | https://test.book.rihlaah.com    | `xrbciziqiuxjadendhdg` |
| Staging (acceptance) | `staging` | https://staging.app.rihlaah.com | https://staging.book.rihlaah.com | `wuvoglhagtozifrocfwy` |
| Production           | `main`    | https://app.rihlaah.com         | https://book.rihlaah.com         | `wtukjbzgkimqfrotrneg` |

Hosting is Vercel, project `rihlaah-platform` on team `rihlaah1`. Every push to
a mapped branch deploys; pull requests get a preview URL.

The bare `book.` host answers with a branded 404 by design — the booking flow
is reached through an organization's own custom domain, or an org-scoped path.
Custom domains are resolved by the middleware host rewrite.

## Local development

```bash
pnpm install
pnpm dev            # -> Supabase develop  (.env.dev)
pnpm dev:local      # -> local Supabase    (.env.localdb)
pnpm dev:staging    # -> Supabase staging  (.env.staging)
```

Runs on http://localhost:3000. Environment files are not in the repo — pull
them from Vercel or ask a maintainer.

To point the app at a backend branch you are testing, start the local Supabase
stack in `rihlaah-backend` first, then use `pnpm dev:local`.

## Checks

```bash
pnpm lint                # eslint, zero warnings allowed
pnpm format:check
pnpm type-check
pnpm test                # vitest
pnpm test:e2e            # playwright
pnpm check:folders       # folder-size and structure limits
pnpm build
```

CI runs the same set per branch (`ci-pr.yml`, `ci-develop.yml`,
`ci-staging.yml`, `ci-main.yml`). Note that PRs which do not target `main`,
`develop` or `staging` — stacked PRs, for instance — run no quality workflow,
so gate those locally.

## Related repos

The schema and every edge function this app calls live in
[rihlaah-backend](https://github.com/Rihlaah/rihlaah-backend). Deploy a backend
change there first when a release needs both.

## Contributing

Branch off `develop`, keep commits small and single-purpose, and open a PR back
to `develop`. See `CLAUDE.md` for the conventions this repo enforces.
