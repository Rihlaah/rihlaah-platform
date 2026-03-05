# Phase 1b: Security & Code Quality in CI/CD Pipeline

## Overview

This document extends the CI/CD pipeline defined in [phase-4-infrastructure&otap.md](./phase-4-infrastructure&otap.md) with comprehensive security scanning and code quality analysis. All changes follow the existing trigger matrix and add new jobs in parallel — no existing structure is altered.

**Stack:** Next.js 15 + TypeScript + React + Supabase + Vercel
**Excluded (not applicable):** Docker-bench, Checkov/Terraform, Bandit, Pylint

---

## Extended Trigger Matrix

| Check                      | PR → any | Merge → develop | Merge → staging | Merge → main |
| -------------------------- | -------- | --------------- | --------------- | ------------ |
| Lint + type-check + format | ✅       | —               | —               | —            |
| Folder structure           | ✅       | —               | —               | —            |
| Unit tests + coverage      | ✅       | —               | —               | —            |
| Security (Gitleaks)        | ✅       | ✅              | ✅              | ✅           |
| Security (TruffleHog) ★    | ✅       | ✅              | ✅              | ✅           |
| SAST (Semgrep + OWASP) ★   | ✅       | —               | —               | ✅           |
| Dependency audit ★         | ✅       | —               | —               | —            |
| SonarCloud analysis ★      | ✅       | —               | —               | ✅           |
| DAST (OWASP ZAP) ★         | —        | ✅              | ✅              | —            |
| E2E (Playwright, Chromium) | —        | ✅              | ✅              | —            |
| Deploy Supabase (nonprod)  | —        | ✅              | ✅              | —            |
| Deploy Supabase (prod)     | —        | —               | —               | ✅ (gated)   |
| Smoke test                 | —        | ✅              | ✅              | ✅           |

★ New checks added in this phase

### Trigger Rationale

| Tool       | Trigger choice                  | Why                                                          |
| ---------- | ------------------------------- | ------------------------------------------------------------ |
| TruffleHog | All (matches Gitleaks)          | Entropy-based scanning complements Gitleaks regex approach   |
| Semgrep    | PR + main                       | Catches issues early on PRs; final gate before prod          |
| pnpm audit | PR only                         | Fast CVE feedback; deps don't change on deploy branches      |
| SonarCloud | PR + main                       | Posts analysis on PR; enforces quality gate at prod boundary |
| OWASP ZAP  | develop + staging (post-deploy) | Needs a live URL; test/acceptance envs only                  |

---

## Tools

### 1. TruffleHog — Secret Scanning (Entropy-Based)

**Why alongside Gitleaks?**
Gitleaks uses regex patterns. TruffleHog uses entropy analysis and verified secret detection. They catch different things.

**Action:** `trufflesecurity/trufflehog@v3`
**Flag:** `--only-verified` — only reports secrets that are confirmed live/active (low false-positive rate)

**PR scan** (uses commit range):

```yaml
- name: TruffleHog Secret Scan
  uses: trufflesecurity/trufflehog@v3
  with:
    path: ./
    base: ${{ github.event.pull_request.base.sha }}
    head: ${{ github.event.pull_request.head.sha }}
    extra_args: --only-verified
```

**Direct push scan** (develops/staging/main):

```yaml
- name: TruffleHog Secret Scan
  uses: trufflesecurity/trufflehog@v3
  with:
    path: ./
    base: HEAD~1
    head: HEAD
    extra_args: --only-verified
```

---

### 2. Semgrep — SAST + OWASP Top 10

**Purpose:** Static Application Security Testing. Detects XSS, SQL injection, SSRF, hardcoded credentials, insecure patterns, and OWASP Top 10 vulnerabilities in TypeScript/React/Next.js code.

**Action:** `semgrep/semgrep-action@v1`
**Rulesets used:**

- `p/typescript` — TypeScript-specific issues
- `p/react` — React security patterns
- `p/owasp-top-ten` — OWASP Top 10 static checks
- `p/nextjs` — Next.js specific misconfigurations

**`SEMGREP_APP_TOKEN` is optional.** Without it, all rules still run locally in CI. With it, findings are also uploaded to the SemgrepCloud dashboard.

```yaml
sast:
  name: SAST (Semgrep)
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4
    - uses: semgrep/semgrep-action@v1
      with:
        config: >-
          p/typescript
          p/react
          p/owasp-top-ten
          p/nextjs
      env:
        SEMGREP_APP_TOKEN: ${{ secrets.SEMGREP_APP_TOKEN }}
```

---

### 3. pnpm audit — Dependency Vulnerability Scanning

**Purpose:** Checks all npm dependencies against the NVD (National Vulnerability Database) for known CVEs.

**Flag:** `--audit-level=high` — only fails on high/critical severity CVEs (moderate and below are reported but non-blocking).

```yaml
dependency-audit:
  name: Dependency Audit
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
    - run: pnpm audit --audit-level=high
```

---

### 4. SonarCloud — Code Quality, Complexity & Coverage

**Purpose:** Comprehensive code health analysis including cyclomatic complexity, code duplication, maintainability rating, and coverage integration. Free for public repositories.

**Action:** `SonarSource/sonarqube-scan-action@v5`

**Setup required:**

1. Sign in at [sonarcloud.io](https://sonarcloud.io) with GitHub
2. Create organisation linked to GitHub org
3. Create project for `rihlaah-platform`
4. Go to My Account → Security → Generate Token
5. Add token to GitHub repo secrets as `SONAR_TOKEN`
6. Create `sonar-project.properties` at the repository root (see below)

```yaml
code-quality:
  name: SonarCloud Analysis
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4
      with:
        fetch-depth: 0
    - uses: pnpm/action-setup@v4
      with:
        version: 10
    - uses: actions/setup-node@v4
      with:
        node-version: '20'
        cache: 'pnpm'
    - run: pnpm install --frozen-lockfile
    - run: pnpm test:coverage
    - uses: SonarSource/sonarqube-scan-action@v5
      env:
        SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}
```

**`sonar-project.properties`** (at repo root):

```properties
sonar.projectKey=rihlaah-platform
sonar.organization=<your-sonarcloud-org-slug>
sonar.sources=app,components,lib,emails
sonar.exclusions=**/node_modules/**,**/*.test.ts,**/*.spec.ts,**/coverage/**,.next/**
sonar.tests=app,components,lib
sonar.test.inclusions=**/*.test.ts,**/*.spec.ts
sonar.javascript.lcov.reportPaths=coverage/lcov.info
sonar.typescript.lcov.reportPaths=coverage/lcov.info
```

---

### 5. OWASP ZAP — Dynamic Application Security Testing (DAST)

**Purpose:** Scans a **running** application for runtime OWASP vulnerabilities — open redirects, missing security headers (CSP, HSTS, X-Frame-Options), clickjacking, injection endpoints, etc. Static tools cannot find these.

**When:** Runs on merge to `develop` and `staging` **after** the smoke test, so the app is confirmed live.

**Action:** `zaproxy/action-baseline@v0.14.0`
**`fail_action: false`** — starts as report-only mode. ZAP creates a GitHub issue and uploads an artifact. Harden to `true` once a baseline is established and false positives are suppressed.

**For ci-develop.yml** (replace `target` URL for ci-staging.yml):

```yaml
dast:
  name: DAST (OWASP ZAP)
  runs-on: ubuntu-latest
  needs: [smoke-test]
  steps:
    - uses: actions/checkout@v4
    - name: ZAP Baseline Scan
      uses: zaproxy/action-baseline@v0.14.0
      with:
        target: 'https://test.app.rihlaah.com'
        fail_action: false
        issue_title: 'ZAP Baseline Scan — Test Environment'
```

**For ci-staging.yml:**

```yaml
dast:
  name: DAST (OWASP ZAP)
  runs-on: ubuntu-latest
  needs: [smoke-test]
  steps:
    - uses: actions/checkout@v4
    - name: ZAP Baseline Scan
      uses: zaproxy/action-baseline@v0.14.0
      with:
        target: 'https://staging.app.rihlaah.com'
        fail_action: false
        issue_title: 'ZAP Baseline Scan — Staging Environment'
```

---

## Coverage Reporting (ci-pr.yml)

The `unit-tests` job is extended to upload a coverage artifact, enabling PR review of test coverage without requiring SonarCloud.

```yaml
- run: pnpm test:coverage
- uses: actions/upload-artifact@v4
  if: always()
  with:
    name: coverage-report
    path: coverage/
```

`pnpm test:coverage` is already defined in `package.json` via `@vitest/coverage-v8`.

---

## OWASP Coverage Summary

| Layer   | Tool       | Type | What it catches                                                           |
| ------- | ---------- | ---- | ------------------------------------------------------------------------- |
| Static  | Semgrep    | SAST | XSS, SQLi, SSRF, hardcoded creds, insecure patterns (`p/owasp-top-ten`)   |
| Static  | pnpm audit | Deps | Known CVEs in npm dependency tree (NVD database)                          |
| Dynamic | OWASP ZAP  | DAST | Missing security headers, open redirects, clickjacking, runtime injection |

---

## Required GitHub Secrets

| Secret              | Required | Purpose                            | How to obtain                                                     |
| ------------------- | -------- | ---------------------------------- | ----------------------------------------------------------------- |
| `SONAR_TOKEN`       | Yes      | SonarCloud project authentication  | sonarcloud.io → My Account → Security → Generate Token            |
| `SEMGREP_APP_TOKEN` | No       | SemgrepCloud dashboard integration | semgrep.dev → Settings → Tokens (Semgrep runs without this token) |

---

## Files Changed

| File                               | Change                                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------------------------- |
| `.github/workflows/ci-pr.yml`      | TruffleHog + `sast` + `dependency-audit` + `code-quality` jobs; coverage in `unit-tests` |
| `.github/workflows/ci-develop.yml` | TruffleHog + `dast` job                                                                  |
| `.github/workflows/ci-staging.yml` | TruffleHog + `dast` job                                                                  |
| `.github/workflows/ci-main.yml`    | TruffleHog + `sast` + `code-quality` jobs                                                |
| `sonar-project.properties`         | Created at repo root                                                                     |

---

## Verification Checklist

- [ ] Open a PR → confirm new jobs appear: `SAST (Semgrep)`, `Dependency Audit`, `SonarCloud Analysis`
- [ ] Confirm TruffleHog runs in the `security` job alongside Gitleaks on PRs
- [ ] Confirm coverage artifact is uploaded to GitHub Actions after `unit-tests`
- [ ] Merge to `develop` → confirm TruffleHog runs + OWASP ZAP creates a GitHub issue/artifact
- [ ] Merge to `main` → confirm Semgrep and SonarCloud run
- [ ] Verify cron workflows (`cron-check-abandoned-bookings.yml`, `daily-system-checks.yml`, etc.) are untouched
- [ ] Verify `deploy-production.yml` is untouched
