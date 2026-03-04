# Phase 4: Infrastructure & OTAP

## 1. Platform

**Web Hosting:** Vercel
**Database / Auth / Functions:** Supabase
**Domain Registrar / DNS:** Cloud86

Vercel is the only viable option for this stack. Native Next.js 15 App Router support,
Server Actions with correct `bodySizeLimit`, SSR cookie middleware, and Turbopack builds.
Revisit only if monthly cost exceeds $500.

---

## 2. Service Naming Conventions

| Service                           | Name               | Notes                                  |
| --------------------------------- | ------------------ | -------------------------------------- |
| Vercel project (web platform)     | `rihlaah-platform` | Single project, branch aliases per env |
| Vercel project (marketing)        | `rihlaah-website`  | Separate Vercel project when ready     |
| Supabase project (production)     | `rihlaah-prod`     | Real users, live Stripe                |
| Supabase project (non-production) | `rihlaah-nonprod`  | Test + Acceptance shared               |
| Edge function namespace           | `rihlaah`          | Supabase auto-prefixes project ref     |
| Internal cron identifier          | `rihlaah-cron-*`   | Used in GitHub workflow names          |

---

## 3. GitHub Organisation — Repository Naming

| Current Name       | Recommended Name   | Reason                                          |
| ------------------ | ------------------ | ----------------------------------------------- |
| `rihlaah-web`      | `rihlaah-platform` | Distinguishes web app from marketing site       |
| `rihlaah-supabase` | `rihlaah-backend`  | Describes function, hides implementation detail |
| `rihlaah-app`      | `rihlaah-mobile`   | Platform-agnostic; clearer than "app"           |
| `rihlaah-website`  | keep as-is         | Clear and correct                               |

**Rename procedure:** GitHub → Settings → rename. All existing git remote URLs auto-redirect.
Update local remotes after rename: `git remote set-url origin <new-url>`

---

## 4. OTAP Design

| Environment | OTAP | Domain                    | Trigger                       | Supabase Project       |
| ----------- | ---- | ------------------------- | ----------------------------- | ---------------------- |
| Local       | O    | `localhost:3000`          | `supabase start` + `pnpm dev` | Local instance         |
| Test        | T    | `test.app.rihlaah.com`    | Push to `develop`             | `rihlaah-nonprod`      |
| Acceptance  | A    | `staging.app.rihlaah.com` | Push to `staging`             | `rihlaah-nonprod`      |
| Production  | P    | `app.rihlaah.com`         | Push to `main`                | `rihlaah-prod`         |
| PR Preview  | —    | Auto Vercel URL           | PR open/update                | `rihlaah-nonprod` vars |

**Why 2 Supabase cloud projects (not 3):**

- Supabase Free Tier allows exactly 2 active projects
- Test and Acceptance share nonprod — acceptable for a 1–3 person team
- Acceptance is a short-lived verification gate, not a long-lived parallel environment
- Upgrade to Supabase Pro ($25/mo) only when compliance or team size requires isolation

---

## 5. Domain Setup

### DNS Records at Cloud86

| Hostname                  | Record Type  | Points To                                        | Environment    |
| ------------------------- | ------------ | ------------------------------------------------ | -------------- |
| `rihlaah.com`             | A / redirect | → `www.rihlaah.com`                              | Apex redirect  |
| `www.rihlaah.com`         | CNAME        | Vercel (`rihlaah-website`)                       | Marketing site |
| `app.rihlaah.com`         | CNAME        | Vercel (`rihlaah-platform` production)           | Production     |
| `staging.app.rihlaah.com` | CNAME        | Vercel (`rihlaah-platform` main branch alias)    | Acceptance     |
| `test.app.rihlaah.com`    | CNAME        | Vercel (`rihlaah-platform` develop branch alias) | Test           |

### Vercel Dashboard Configuration

1. Add `app.rihlaah.com` → Production domain (linked to `main` branch — production deployments only)
2. Add `staging.app.rihlaah.com` → Preview domain, git branch filter: `staging`
3. Add `test.app.rihlaah.com` → Preview domain, git branch filter: `develop`
4. PR preview URLs → auto-generated `rihlaah-platform-git-{branch}-{org}.vercel.app`

---

## 6. Environment Variable Matrix

| Variable                        | Local (`.env.local`)     | Test (`develop` branch)        | Acceptance (`staging` branch)     | Production                |
| ------------------------------- | ------------------------ | ------------------------------ | --------------------------------- | ------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | `http://127.0.0.1:54321` | nonprod URL                    | nonprod URL                       | **prod URL**              |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | local key                | nonprod anon                   | nonprod anon                      | **prod anon**             |
| `SUPABASE_SERVICE_ROLE_KEY`     | local key                | nonprod service role           | nonprod service role              | **prod service role**     |
| `STRIPE_SECRET_KEY`             | `sk_test_...`            | `sk_test_...`                  | `sk_test_...`                     | **`sk_live_...`**         |
| `STRIPE_WEBHOOK_SECRET`         | Stripe CLI `whsec_`      | test `whsec_`                  | test `whsec_`                     | **live `whsec_`**         |
| `RESEND_API_KEY`                | test key                 | test key                       | test key                          | **prod key**              |
| `NEXT_PUBLIC_SITE_URL`          | `http://localhost:3000`  | `https://test.app.rihlaah.com` | `https://staging.app.rihlaah.com` | `https://app.rihlaah.com` |
| `ADMIN_SECRET`                  | dev value                | unique                         | unique                            | **unique**                |
| `CRON_SECRET`                   | dev value                | unique                         | unique                            | **unique**                |

**Critical rule:** `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET`, and `CRON_SECRET`
must never be shared between production and any other environment.

### Vercel Variable Scoping

- **Production vars:** Scope = "Production" only (auto-deploys from `main`)
- **Acceptance vars:** Scope = "Preview", git branch filter = `staging`
- **Test vars:** Scope = "Preview", git branch filter = `develop`
- **PR preview vars:** Scope = "Preview" (no branch filter; use nonprod values)

---

## 7. Branching Strategy

```
feature/* ──PR──→ develop ──push──→ test.app.rihlaah.com
                     │
                     └──PR──→ staging ──push──→ staging.app.rihlaah.com
                                  │
                                  └──PR──→ main ──push──→ app.rihlaah.com

hotfix/* ──PR──→ main ──push──→ production (app.rihlaah.com)
                      │
                      └──cherry-pick──→ staging ──→ develop
```

| Branch      | Purpose                      | Auto-Deploys To           |
| ----------- | ---------------------------- | ------------------------- |
| `main`      | Production-ready code        | `app.rihlaah.com`         |
| `staging`   | Acceptance / pre-prod gate   | `staging.app.rihlaah.com` |
| `develop`   | Integration branch           | `test.app.rihlaah.com`    |
| `feature/*` | Feature work, short-lived    | PR preview URL            |
| `hotfix/*`  | Emergency fixes, short-lived | PR preview URL            |

---

## 8. Branch Protection Rules

### `main`

- Require pull request before merging — no direct push
- Require 1 approval
- Required status checks: `quality`, `unit-tests`, `security`
- Require branch up-to-date before merge
- No force push
- No deletion
- Merge strategy: squash merge (enforces linear history)

### `staging`

- Require pull request before merging
- Required status checks: `quality`, `unit-tests`
- No force push
- Merge strategy: squash merge

### `develop`

- Require pull request before merging
- Required status checks: `quality`, `unit-tests`
- No force push
- Merge strategy: squash merge

### `feature/*`, `hotfix/*`, and all other short-lived branches

- No restrictions
- Auto-delete branch on PR merge

---

## Branch Naming Convention

All branches must follow `<type>/<kebab-case-description>`. `main` and `develop` are exempt.

| Prefix       | Purpose                                     | Example                            |
| ------------ | ------------------------------------------- | ---------------------------------- |
| `feature/*`  | New functionality or user-facing capability | `feature/add-booking-notes`        |
| `fix/*`      | Bug fix via normal PR process               | `fix/booking-total-calculation`    |
| `hotfix/*`   | Urgent production fix — branches off `main` | `hotfix/stripe-webhook-500`        |
| `refactor/*` | Code restructuring, no behavior change      | `refactor/extract-payment-service` |
| `chore/*`    | Tooling, dependencies, config               | `chore/update-supabase-client`     |
| `docs/*`     | Documentation only                          | `docs/update-api-reference`        |
| `test/*`     | Tests only                                  | `test/booking-flow-e2e`            |
| `infra/*`    | CI/CD, OTAP, infrastructure                 | `infra/add-smoke-test`             |

When in doubt, use `feature/*`.

### Enforcement — Two Layers

**Layer 1: Local (Husky `pre-push` hook)**

`.husky/pre-push` rejects pushes from branches that don't match the pattern. Runs automatically on every `git push`. No setup required — installed via `pnpm install`.

**Layer 2: GitHub Repository Rulesets (server-side)**

Catches pushes that bypass Husky (e.g. `--no-verify`, CI runners, web UI). **Requires GitHub Pro or Team plan.**

_Branch naming ruleset_ — `GitHub → Settings → Rules → Rulesets → New ruleset`:

- Name: `Branch naming` · Target: **All branches** · Exclude `main` and `develop` by name
- Rule: Branch name must match `^(main|develop|(feature|fix|hotfix|refactor|chore|docs|test|infra)/.+)$`

_Tag naming ruleset_ — same path, second ruleset:

- Name: `Tag naming` · Target: **All tags**
- Rule: Tag name must match `^v[0-9]+\.[0-9]+\.[0-9]+$`

The tag ruleset prevents typos from triggering the production deploy pipeline.

---

## 9. Pull Request Strategy

### Commit Format (commitlint already configured)

```
<type>: <concise description>

feat:      new functionality
fix:       bug fix
refactor:  code change without feature or bug
test:      adding or updating tests
chore:     tooling, CI, dependencies
docs:      documentation only
```

**PR title must follow the same format.**

### PR Template

Required for all PRs targeting `develop` or `main`. Template at `.github/pull_request_template.md`:

```markdown
## What changed

<!-- One sentence describing the change -->

## Why

<!-- The reason this change is needed -->

## How to test

<!-- Steps to verify the change works -->

## Checklist

- [ ] Tests pass locally
- [ ] Types pass locally
- [ ] No secrets committed
- [ ] PR title follows conventional commit format
```

---

## 10. CI/CD Workflows

### Trigger Matrix

| Check                      | PR → any branch | Merge → develop | Merge → staging | Merge → main |
| -------------------------- | --------------- | --------------- | --------------- | ------------ |
| Lint + type-check + format | ✅              | —               | —               | —            |
| Folder structure           | ✅              | —               | —               | —            |
| Unit tests (vitest)        | ✅              | —               | —               | —            |
| Security (Gitleaks)        | ✅              | ✅              | ✅              | ✅           |
| E2E (Playwright, Chromium) | —               | ✅              | ✅              | —            |
| Deploy Supabase (nonprod)  | —               | ✅              | ✅              | —            |
| Deploy Supabase (prod)     | —               | —               | —               | ✅ (gated)   |
| Smoke test                 | —               | ✅              | ✅              | ✅           |

> Vercel handles all branch deployments automatically — no promotion step needed.

---

### `.github/workflows/ci-pr.yml` — PR Quality Gate

**Trigger:** `pull_request` targeting `develop`, `staging`, or `main`

**Replaces:** existing `ci-test.yml` + `gitleaks.yml`

```yaml
name: CI — PR Checks

on:
  pull_request:
    branches: [main, staging, develop]

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  quality:
    name: Quality
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 10
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - run: pnpm lint
      - run: pnpm format:check
      - run: pnpm type-check
      - run: pnpm check:folders

  unit-tests:
    name: Unit Tests
    runs-on: ubuntu-latest
    needs: quality
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 10
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - run: pnpm test:coverage
        env:
          NEXT_PUBLIC_SUPABASE_URL: https://placeholder.supabase.co
          NEXT_PUBLIC_SUPABASE_ANON_KEY: placeholder
          SUPABASE_SERVICE_ROLE_KEY: placeholder
          NEXT_PUBLIC_SITE_URL: http://localhost:3000
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: coverage-report
          path: coverage/
          retention-days: 14

  security:
    name: Secret Scan
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - name: Install gitleaks
        run: |
          curl -sSfL https://github.com/gitleaks/gitleaks/releases/download/v8.21.2/gitleaks_8.21.2_linux_x64.tar.gz \
            | tar xz -C /usr/local/bin gitleaks
      - name: Run gitleaks
        run: gitleaks detect --source . -c .gitleaks.toml --verbose --log-opts="$LOG_OPTS"
        env:
          LOG_OPTS: ${{ format('{0}...{1}', github.event.pull_request.base.sha, github.event.pull_request.head.sha) }}
```

**Key changes from existing `ci-test.yml`:**

- `continue-on-error: true` removed — lint/format/type-check are hard failures
- E2E removed from PR pipeline — runs post-merge on `develop`/`main` only
- Gitleaks integrated inline — `gitleaks.yml` can be deleted

---

### `.github/workflows/ci-develop.yml` — Test Environment

**Trigger:** `push` to `develop` → deploys to `test.app.rihlaah.com` (Vercel auto-deploys the branch)

```yaml
name: CI — Test Environment

on:
  push:
    branches: [develop]

jobs:
  e2e:
    name: E2E Tests
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 10
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - uses: actions/cache@v4
        with:
          path: ~/.cache/ms-playwright
          key: ${{ runner.os }}-playwright-${{ hashFiles('package.json') }}
      - run: pnpm exec playwright install chromium --with-deps
      - run: pnpm test:e2e:ci
        env:
          NEXT_PUBLIC_SUPABASE_URL: ${{ secrets.NONPROD_SUPABASE_URL }}
          NEXT_PUBLIC_SUPABASE_ANON_KEY: ${{ secrets.NONPROD_SUPABASE_ANON_KEY }}
          NEXT_PUBLIC_SITE_URL: https://test.app.rihlaah.com
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: playwright-report-develop
          path: playwright-report/
          retention-days: 7

  deploy-supabase:
    name: Deploy Supabase (nonprod)
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: supabase/setup-cli@v1
        with:
          version: latest
      - run: supabase db push --project-ref ${{ secrets.SUPABASE_NONPROD_REF }}
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}

  smoke-test:
    name: Smoke Test — test.app.rihlaah.com
    runs-on: ubuntu-latest
    needs: [e2e, deploy-supabase]
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 10
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - uses: actions/cache@v4
        with:
          path: ~/.cache/ms-playwright
          key: ${{ runner.os }}-playwright-${{ hashFiles('package.json') }}
      - run: pnpm exec playwright install chromium --with-deps
      - run: pnpm test:smoke
        env:
          NEXT_PUBLIC_SITE_URL: https://test.app.rihlaah.com
```

---

### `.github/workflows/ci-staging.yml` — Acceptance Environment

**Trigger:** `push` to `staging` → deploys to `staging.app.rihlaah.com` (Vercel auto-deploys the branch)

Same structure as `ci-develop.yml` with:

- `NEXT_PUBLIC_SITE_URL: https://staging.app.rihlaah.com`
- Artifact name: `playwright-report-staging`
- `SUPABASE_NONPROD_REF` (same nonprod project as test)

---

### `.github/workflows/ci-main.yml` — Production Deploy

**Trigger:** `push` to `main` → Vercel auto-deploys to `app.rihlaah.com`

```yaml
name: CI — Production

on:
  push:
    branches: [main]

jobs:
  security:
    name: Secret Scan
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - name: Install gitleaks
        run: |
          curl -sSfL https://github.com/gitleaks/gitleaks/releases/download/v8.21.2/gitleaks_8.21.2_linux_x64.tar.gz \
            | tar xz -C /usr/local/bin gitleaks
      - name: Run gitleaks
        run: gitleaks detect --source . -c .gitleaks.toml --verbose

  deploy-supabase:
    name: Deploy Supabase (production)
    runs-on: ubuntu-latest
    needs: security
    environment: production
    steps:
      - uses: actions/checkout@v4
      - uses: supabase/setup-cli@v1
        with:
          version: latest
      - run: supabase db push --project-ref ${{ secrets.SUPABASE_PROD_REF }}
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}

  smoke-test:
    name: Smoke Test — app.rihlaah.com
    runs-on: ubuntu-latest
    needs: deploy-supabase
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 10
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'pnpm'
      - run: pnpm install --frozen-lockfile
      - uses: actions/cache@v4
        with:
          path: ~/.cache/ms-playwright
          key: ${{ runner.os }}-playwright-${{ hashFiles('package.json') }}
      - run: pnpm exec playwright install chromium --with-deps
      - run: pnpm test:smoke
        env:
          NEXT_PUBLIC_SITE_URL: https://app.rihlaah.com
```

**`environment: production` gate:** Configure in GitHub Settings → Environments →
production. Add yourself as required reviewer. The Supabase prod migration requires
explicit approval before running — the PR approval on `main` is the first gate,
this is the second gate scoped specifically to the database migration.

---

### Existing Cron Workflows — No Changes

The following 4 workflows target production only and must not be parameterized:

- `cron-check-abandoned-bookings.yml` — every 10 minutes
- `daily-system-checks.yml` — daily 02:00 UTC
- `trigger-reminders.yml` — daily 09:00 UTC
- `update-pilgrim-status-cronjob.yml` — daily 23:01 UTC

These read `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_PROJECT_REF`, `NEXT_PUBLIC_SITE_URL`,
and `CRON_SECRET` from GitHub Secrets — all scoped to production values. Leave them untouched.

---

## 11. Required GitHub Secrets

| Secret                      | Used In                      | Description                     |
| --------------------------- | ---------------------------- | ------------------------------- |
| `SUPABASE_ACCESS_TOKEN`     | All deploy workflows         | Supabase CLI auth token         |
| `SUPABASE_NONPROD_REF`      | ci-develop, ci-staging       | Non-prod project reference      |
| `SUPABASE_PROD_REF`         | ci-main                      | Production project reference    |
| `NONPROD_SUPABASE_URL`      | ci-develop, ci-staging (E2E) | Non-prod Supabase URL for tests |
| `NONPROD_SUPABASE_ANON_KEY` | ci-develop, ci-staging (E2E) | Non-prod anon key for tests     |
| `SUPABASE_SERVICE_ROLE_KEY` | Cron workflows               | Production service role key     |
| `SUPABASE_PROJECT_REF`      | Cron workflows               | Production project reference    |
| `NEXT_PUBLIC_SITE_URL`      | Cron workflows               | `https://app.rihlaah.com`       |
| `CRON_SECRET`               | Cron workflows               | Production cron secret          |

> Vercel deploys all branches automatically — no `VERCEL_TOKEN`, `VERCEL_ORG_ID`, or `VERCEL_PROJECT_ID` secrets needed in CI.

---

## 12. Stripe Per-Environment Configuration

| Environment | Stripe Mode           | Webhook Endpoint                                  |
| ----------- | --------------------- | ------------------------------------------------- |
| Local       | Test (`sk_test_`)     | Stripe CLI → `localhost:3000`                     |
| Test        | Test (`sk_test_`)     | Edge function → `https://test.app.rihlaah.com`    |
| Acceptance  | Test (`sk_test_`)     | Edge function → `https://staging.app.rihlaah.com` |
| Production  | **Live** (`sk_live_`) | Edge function → `https://app.rihlaah.com`         |

Configure two webhooks in Stripe Dashboard:

- Test mode: endpoint = `https://<nonprod-ref>.supabase.co/functions/v1/webhook-stripe`
- Live mode: endpoint = `https://<prod-ref>.supabase.co/functions/v1/webhook-stripe`

---

## 13. Verification Checklist

**Branching**

- [ ] `develop` branch created from `main`
- [ ] `staging` branch created from `main`
- [ ] Branch protection rules applied to `main` (PR required, 1 approval, squash merge)
- [ ] Branch protection rules applied to `staging` (PR required, squash merge)
- [ ] Branch protection rules applied to `develop` (PR required, squash merge)

**Vercel**

- [ ] Vercel project `rihlaah-platform` created and connected to repo
- [ ] Production domain: `app.rihlaah.com` added and verified (linked to `main`)
- [ ] Branch alias: `staging.app.rihlaah.com` → `staging` branch
- [ ] Branch alias: `test.app.rihlaah.com` → `develop` branch
- [ ] DNS records at Cloud86 pointing to Vercel for all 3 domains
- [ ] Environment variables scoped correctly per environment in Vercel dashboard

**Supabase**

- [ ] `rihlaah-nonprod` project created
- [ ] All migrations applied to nonprod (`supabase db push --project-ref <nonprod-ref>`)
- [ ] All 22 edge functions deployed to nonprod
- [ ] `rihlaah-prod` confirmed as production project

**GitHub Actions**

- [ ] `ci-pr.yml` targets `develop`, `staging`, and `main`
- [ ] `ci-develop.yml` created (push to `develop`)
- [ ] `ci-staging.yml` created (push to `staging`)
- [ ] `ci-main.yml` created (push to `main`, with `environment: production` gate)
- [ ] `environment: production` created in GitHub Settings with required reviewer
- [ ] All GitHub Secrets configured

**End-to-End Validation**

- [ ] PR to `develop` → quality + unit-tests + security pass
- [ ] Merge to `develop` → `test.app.rihlaah.com` live, E2E + smoke pass
- [ ] PR to `staging` → quality + unit-tests + security pass
- [ ] Merge to `staging` → `staging.app.rihlaah.com` live, E2E + smoke pass
- [ ] PR to `main` → quality + unit-tests + security pass
- [ ] Merge to `main` → manual approval → `app.rihlaah.com` live, smoke passes
- [ ] All 4 cron workflows still function correctly against production
