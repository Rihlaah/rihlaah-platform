# rihlaah-platform

The web app Rihlaah's customers use: the organization dashboard for managing
trips, bookings and pilgrims, plus the public booking flow their own travellers
go through.

**Stack:** Next.js 16 (App Router, Turbopack) · React 19 · TypeScript · pnpm · Supabase
(Node >= 26, `pnpm@10.33.0`; do not use npm or yarn)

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
pnpm dev:prod       # -> Supabase production (.env.prod), use with care
```

Runs on http://localhost:3000. Environment files (`.env*`) are git-ignored; only
`.env.example` is in the repo. Pull the real ones from Vercel or ask a
maintainer. `pnpm dev:ci` runs the dev server on the ambient environment with
no env file (CI and Playwright).

To point the app at a backend branch you are testing, start the local Supabase
stack in `rihlaah-backend` first, then use `pnpm dev:local`.

## Checks

```bash
pnpm lint                # eslint, zero warnings allowed
pnpm format:check        # prettier
pnpm type-check
pnpm check:folders       # folder-size limits (python) + structure lint
pnpm test                # vitest (also test:unit, test:ui, test:api, test:integration)
pnpm test:coverage       # vitest with coverage
pnpm test:e2e            # playwright
pnpm build
pnpm validate            # lint + type-check + build
```

Pull requests to `develop`, `staging` or `main` run `ci-pr.yml`: lint, format,
type-check and folder checks, unit tests with coverage, the room-matcher MC/DC
suite, gitleaks, Semgrep, a dependency audit (osv-scanner) and a test of
`scripts/ci/next-version.sh`. Pushes to a mapped branch run that branch's
pipeline (`ci-develop.yml`, `ci-staging.yml`, `ci-main.yml`): security and SAST
scans, a smoke test and DAST. A PR to `main` also runs the `qa-signoff.yml`
check (ticked QA checkbox plus evidence in the PR description; it warns, it does not block), and PR titles
are checked by `pr-title.yml`. PRs that target any other branch — stacked PRs,
for instance — run no quality workflow, so gate those locally.

## Versioning and app contracts

- **Version file and tags:** `package.json` `version`; tags are `platform-v`
  (`platform-vX.Y.Z-dev.N` on develop, `platform-vX.Y.Z-rc.N` on staging,
  `platform-vX.Y.Z` on main). `-dev.N` and `-rc.N` are git tags only; never
  delete or move one, or a number could come to mean two commits.
- **Release channel on the site:** the footer and the Sentry release show
  `X.Y.Z-dev` on develop, `X.Y.Z-rc` on staging and plain `X.Y.Z` elsewhere,
  from the branch Vercel builds (`src/lib/build-info.ts`). Vercel cannot know
  `N`: look up the tag on the commit in the footer. A failed `Tag develop` job
  is only a warning; the next push to develop numbers the missed commits.
- **Bump from the PR title:** `!` (or a `BREAKING CHANGE:` footer) is MAJOR,
  `feat` is MINOR, anything else is PATCH (`release:` never bumps). The squash
  commit takes the PR title, so use the highest-impact type in the PR. Titles
  follow `<type>(<optional scope>)!: <subject>`, at most 72 characters.
- **Bot PR:** after each merge to `develop`, `version-pr.yml` opens or updates a
  `release: X.Y.Z` PR. Merge it before promoting `develop` to staging, or the
  "Version guard" in `ci-staging.yml` fails. Nobody edits `version` by hand,
  except a hotfix PR to `main`, which bumps PATCH.
- **Contracts:** the mobile app reads versioned contracts. Contract 0 (schema
  `public`, mobile 1.x) is retired (backend migration
  `20261201033826_retire_app_contract_0.sql`): mobile 1.x gets 426 and the
  update screen. Only contract 1 (`app_v1`, mobile >= 2.0.0) is live; the
  registry is `public.app_contracts`. This platform is a web app: it reads
  `public` directly, sends no `x-app-*` headers and is not behind the
  forced-update gate, so the retirement does not affect it. It must stay
  compatible with the live `public` schema: the backend never drops or changes
  anything a live contract uses. Realtime stays on `public` tables and is used
  only as a "something changed" signal.
- **Deploy order, per environment:** backend, then admin/platform, then mobile.
  Each step starts after the previous deploy is green. When a change needs a new
  backend column or RPC, merge and deploy the backend first.
- **Protection** lives in the backend (view dependencies, `deno task
contract:check` snapshots, the retire gate `contract_retire_readiness`, 426
  for retired contracts); the platform only has to follow the order above.

Worked example (how contract 0 was retired): `groups.guide_id` became the
many-to-many `group_guides`. The backend migration changed `public`, added
`app_v1` and kept a trigger-synced `guide_id` compat column for contract 0. It
reached production first; phones on 1.x kept reading `public`. Mobile 2.0.0 then
shipped on `app_v1`. Contract 0 was retired only after both stores had
released 2.0.0, the minimum version on both platforms was 2.0.0 and no user was
left on it. Platform code switched to `group_guides` in a PR deployed after the
backend.

Recipes, the full worked timeline and the forced-update policy
(`app_version_policy`) are in `docs/versioning-and-compatibility.md` in the
Rihlaah workspace docs.

Platform 3.0.0 marks the Rihlaah 3 generation, together with mobile 3.0.0, backend 3.0.0 and the
shared packages `rihlaah_data`, `rihlaah_core` and `rihlaah_ui` 3.0.0. Nothing changes for users or
data. The step from 1.x was set once by hand, by the product owner's decision of 2026-12-23; from
3.0.0 on the version bot computes every version again.

## Related repos

The schema and every edge function this app calls live in
[rihlaah-backend](https://github.com/Rihlaah/rihlaah-backend). Deploy a backend
change there first when a release needs both.

## Contributing

Branch off `develop`, keep commits small and single-purpose, and open a PR back
to `develop`. See `CLAUDE.md` for the conventions this repo enforces.
