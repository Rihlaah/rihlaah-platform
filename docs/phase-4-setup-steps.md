# Phase 4 — Setup Steps by Provider

Steps sorted by provider. Complete them in order: GitHub → Vercel → Cloud86 → Stripe → Supabase → Verify.

**Deployment model:** branch-based. Push to `develop` → test, `staging` → acceptance, `main` → production. No tags required.

---

## GitHub

### 1. Rename repositories

Go to each repo → **Settings → General → Repository name**

| Current name       | New name           |
| ------------------ | ------------------ |
| `rihlaah-web`      | `rihlaah-platform` |
| `rihlaah-supabase` | `rihlaah-backend`  |
| `rihlaah-app`      | `rihlaah-mobile`   |
| `rihlaah-website`  | keep as-is         |

After renaming, update local remotes:

```bash
git remote set-url origin <new-url>
```

### 2. Create `develop` and `staging` branches

```bash
git checkout main
git checkout -b develop
git push -u origin develop

git checkout main
git checkout -b staging
git push -u origin staging
```

### 3. Branch protection — `main`

**Settings → Branches → Add rule → `main`**

> **Note:** Required approvals and required status checks are only available for private repos on **GitHub Pro, Team, or Enterprise**. On a free plan with a private repo, skip those two settings — the rest still applies.

- Require a pull request before merging
- Required approvals: **1** _(Pro/Team only)_
- Required status checks: `quality`, `unit-tests`, `security` _(Pro/Team only)_
- Require branches to be up to date before merging _(Pro/Team only)_
- Do not allow force pushes
- Do not allow deletion
- Allow squash merging only (disable merge commits and rebase)

### 4. Branch protection — `staging`

**Settings → Branches → Add rule → `staging`**

> **Note:** Required status checks are only available on **GitHub Pro, Team, or Enterprise** for private repos.

- Require a pull request before merging
- Required status checks: `quality`, `unit-tests` _(Pro/Team only)_
- Do not allow force pushes
- Allow squash merging only

### 5. Branch protection — `develop`

**Settings → Branches → Add rule → `develop`**

> **Note:** Required status checks are only available on **GitHub Pro, Team, or Enterprise** for private repos.

- Require a pull request before merging
- Required status checks: `quality`, `unit-tests` _(Pro/Team only)_
- Do not allow force pushes
- Allow squash merging only

### 7. Branch protection — `feature/*` and `hotfix/*`

- No restrictions
- Enable: **Automatically delete head branches** (Settings → General → Pull Requests)

### 8. Create `production` environment

**Settings → Environments → New environment → `production`**

- Add yourself as required reviewer
- Supabase prod migration in `ci-main.yml` requires explicit approval before running

### 9. Add branch naming ruleset

> **Local enforcement** is already implemented via `.husky/pre-push`. The ruleset below is the server-side backstop. **Requires GitHub Pro or Team plan.**

**Settings → Rules → Rulesets → New ruleset**

- Name: `Branch naming`
- Enforcement: **Active**
- Target: **All branches**
- Add exclusions by name: `main`, `develop`, `staging`
- Rule: **Branch name pattern must match a given regex**
- Regex: `^(main|develop|staging|(feature|fix|hotfix|refactor|chore|docs|test|infra)/.+)$`

### 10. Add GitHub Secrets

**Settings → Secrets and variables → Actions → New repository secret**

| Secret                      | Value source                                |
| --------------------------- | ------------------------------------------- |
| `SUPABASE_ACCESS_TOKEN`     | Supabase Dashboard → Account → Access Token |
| `SUPABASE_NONPROD_REF`      | Supabase `rihlaah-nonprod` project ref      |
| `SUPABASE_PROD_REF`         | Supabase `rihlaah-prod` project ref         |
| `NONPROD_SUPABASE_URL`      | Supabase `rihlaah-nonprod` project URL      |
| `NONPROD_SUPABASE_ANON_KEY` | Supabase `rihlaah-nonprod` anon key         |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase `rihlaah-prod` service role key    |
| `SUPABASE_PROJECT_REF`      | Supabase `rihlaah-prod` project ref         |
| `NEXT_PUBLIC_SITE_URL`      | `https://app.rihlaah.com`                   |
| `CRON_SECRET`               | Generate a unique secret for production     |

> No Vercel tokens needed — Vercel deploys all branches automatically.

### 11. Workflow files (already created in this repo)

Files committed:

- `.github/workflows/ci-pr.yml` — PR quality gate (targets `develop`, `staging`, `main`)
- `.github/workflows/ci-develop.yml` — Test environment (push to `develop`)
- `.github/workflows/ci-staging.yml` — Acceptance environment (push to `staging`)
- `.github/workflows/ci-main.yml` — Production deploy (push to `main`, gated)
- `.github/pull_request_template.md` — PR template

Leave these cron workflows untouched:

- `cron-check-abandoned-bookings.yml`
- `daily-system-checks.yml`
- `trigger-reminders.yml`
- `update-pilgrim-status-cronjob.yml`

---

## Vercel

### 1. Create project `rihlaah-platform`

- **New Project → Import Git Repository** → select `rihlaah-platform` (renamed repo)
- Framework preset: **Next.js**
- Root directory: `/` (or the app root)
- Production branch: `main` (Vercel default — auto-deploys to `app.rihlaah.com`)

### 2. Add production domain

**Project → Settings → Domains → Add**

- Domain: `app.rihlaah.com`
- Assign to: **Production** deployments only (linked to `main`)

### 3. Add branch alias domains

**Project → Settings → Domains → Add**

| Domain                    | Git Branch | Type    |
| ------------------------- | ---------- | ------- |
| `staging.app.rihlaah.com` | `staging`  | Preview |
| `test.app.rihlaah.com`    | `develop`  | Preview |

### 4. Configure environment variables

**Project → Settings → Environment Variables**

Add each variable with the correct scope:

| Variable                        | Production scope (`main`) | Preview (`staging`)               | Preview (`develop`)            | Preview (no filter) |
| ------------------------------- | ------------------------- | --------------------------------- | ------------------------------ | ------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | prod URL                  | nonprod URL                       | nonprod URL                    | nonprod URL         |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | prod anon key             | nonprod anon                      | nonprod anon                   | nonprod anon        |
| `SUPABASE_SERVICE_ROLE_KEY`     | prod service role         | nonprod role                      | nonprod role                   | nonprod role        |
| `STRIPE_SECRET_KEY`             | `sk_live_...`             | `sk_test_...`                     | `sk_test_...`                  | `sk_test_...`       |
| `STRIPE_WEBHOOK_SECRET`         | live `whsec_`             | test `whsec_`                     | test `whsec_`                  | test `whsec_`       |
| `RESEND_API_KEY`                | prod key                  | test key                          | test key                       | test key            |
| `NEXT_PUBLIC_SITE_URL`          | `https://app.rihlaah.com` | `https://staging.app.rihlaah.com` | `https://test.app.rihlaah.com` | (auto Vercel URL)   |
| `ADMIN_SECRET`                  | unique prod value         | unique                            | unique                         | unique              |
| `CRON_SECRET`                   | unique prod value         | unique                            | unique                         | unique              |

**Critical:** `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET`, and `CRON_SECRET` must never be shared between production and any other environment.

---

## Cloud86

### 1. Add DNS records

Log in to Cloud86 → DNS Management for `rihlaah.com`

| Hostname             | Type         | Value / Points To                                  |
| -------------------- | ------------ | -------------------------------------------------- |
| `rihlaah.com` (apex) | A / Redirect | Redirect to `www.rihlaah.com`                      |
| `www`                | CNAME        | Vercel — `rihlaah-website` project domain          |
| `app`                | CNAME        | Vercel — `rihlaah-platform` production domain      |
| `staging.app`        | CNAME        | Vercel — `rihlaah-platform` `main` branch alias    |
| `test.app`           | CNAME        | Vercel — `rihlaah-platform` `develop` branch alias |

Get the exact Vercel CNAME target from: **Vercel Project → Settings → Domains → DNS Records**

---

## Stripe

### 1. Configure test mode webhook ✅

**Stripe Dashboard → Test mode → Developers → Webhooks → Add endpoint**

- Endpoint URL: `https://<nonprod-ref>.supabase.co/functions/v1/webhook-stripe`
- Events: select all relevant events (payments, subscriptions)
- Copy the `whsec_` secret → add to Vercel as `STRIPE_WEBHOOK_SECRET` for test/preview scopes

### 2. Configure live mode webhook

> **Blocked:** waiting for colleague to complete Stripe business verification before live mode is unlocked.

**Stripe Dashboard → Live mode → Developers → Webhooks → Add endpoint**

- Endpoint URL: `https://<prod-ref>.supabase.co/functions/v1/webhook-stripe`
- Events: same as test mode
- Copy the `whsec_` secret → add to Vercel as `STRIPE_WEBHOOK_SECRET` for production scope

---

## Supabase

> **Why 2 projects instead of Supabase Branching?**
>
> Supabase Branching allows 1 project with persistent branches for staging — which sounds ideal.
> But it is **not free**: a persistent branch on Micro Compute costs ~$10/month, is not covered
> by the spend cap, and compute credits do not apply to branching. It also requires the Pro plan
> ($25/month) to enable. Two separate free-tier projects (nonprod + prod) give the same isolation
> at zero cost. Revisit branching only if you upgrade to Pro and want tighter git-to-environment
> integration.

### 1. Create `rihlaah-nonprod` project

**Supabase Dashboard → New Project**

- Name: `rihlaah-nonprod`
- Region: same as prod
- Copy project ref, URL, anon key, service role key → add to Vercel and GitHub Secrets

### 2. Apply migrations to nonprod

```bash
supabase link --project-ref <nonprod-ref>
supabase db push
```

### 3. Deploy all edge functions to nonprod

```bash
supabase link --project-ref <nonprod-ref>
supabase functions deploy
```

### 4. Apply migrations to prod

```bash
supabase link --project-ref <prod-ref>
supabase db push
```

### 5. Deploy all edge functions to prod

```bash
supabase link --project-ref <prod-ref>
supabase functions deploy
```

### 6. Confirm `rihlaah-prod`

Verify existing `rihlaah-prod` project is the production project. Copy its project ref, URL, anon key, and service role key → add to Vercel (production scope) and GitHub Secrets.

---

## Verification checklist

### Branching

- [x] `develop` branch created from `main`
- [ ] `staging` branch created from `main`
- [x] Branch protection on `main` (PR required, 1 approval, squash merge, status checks)
- [ ] Branch protection on `staging` (PR required, squash merge, status checks)
- [x] Branch protection on `develop` (PR required, squash merge, status checks)
- [x] Branch naming enforced locally via `.husky/pre-push`
- [ ] Branch naming ruleset updated in GitHub to include `staging` _(Pro/Team only)_

### GitHub Actions

- [x] `ci-pr.yml` active — triggers on PR to `develop`/`staging`/`main`
- [x] `ci-develop.yml` active — triggers on push to `develop`
- [ ] `ci-staging.yml` created — triggers on push to `staging`
- [ ] `ci-main.yml` updated — triggers on push to `main` (production deploy, gated)
- [x] `environment: production` created with required reviewer
- [ ] All GitHub Secrets configured

### Vercel

- [x] `rihlaah-platform` project created and connected to repo
- [ ] `app.rihlaah.com` added as production domain and verified (linked to `main`)
- [ ] `staging.app.rihlaah.com` → `staging` branch alias
- [ ] `test.app.rihlaah.com` → `develop` branch alias
- [ ] All environment variables scoped correctly

### Cloud86

- [x] `app` CNAME → Vercel production _(after Vercel)_
- [x] `staging.app` CNAME → Vercel `main` alias
- [x] `test.app` CNAME → Vercel `develop` alias
- [x] `www` CNAME → Vercel `rihlaah-website`
- [x] Apex redirect → `www.rihlaah.com`

### Stripe

- [x] Test mode webhook configured
- [ ] Live mode webhook configured _(blocked: colleague must complete Stripe business verification)_

### Supabase

- [x] `rihlaah-nonprod` project created
- [x] All migrations applied to nonprod
- [x] All edge functions deployed to nonprod
- [x] `rihlaah-prod` confirmed as production project
- [x] Migrations on prod — no new migrations applied (expected: prod was pre-existing, all schema already present)

### End-to-end validation

- [ ] PR to `develop` → quality + unit-tests + security pass
- [ ] Merge to `develop` → `test.app.rihlaah.com` live, E2E + smoke pass
- [ ] PR to `staging` → quality + unit-tests + security pass
- [ ] Merge to `staging` → `staging.app.rihlaah.com` live, E2E + smoke pass
- [ ] PR to `main` → quality + unit-tests + security pass
- [ ] Merge to `main` → manual approval → Supabase prod migrated → `app.rihlaah.com` live, smoke passes
- [ ] All 4 cron workflows still function correctly against production
