# Phase 3: Testing Infrastructure Setup

## Context

Phase 1 (Security) is merged. Phase 2 (Tooling) PR is open.
Phase 3 installs the testing foundation — tooling, conventions, configs,
and 1–2 minimal example tests per category. No business logic is tested
deeply. All thresholds warn only. Failing tests do not fail CI yet.

This phase creates the safety nets that Phase 5 (Architecture) depends on.

---

## Architecture Decision Summary

### Unit · Integration · API · UI · Regression → **Vitest + @testing-library/react**

**Why Vitest over Jest:**
Jest requires Babel or SWC to process ESM and modern TypeScript. Vitest
uses its own Vite instance — native ESM, no transform config, no conflict
with Turbopack (they run as separate processes). Vitest's fake timers use
`@sinonjs/fake-timers`, which is more predictable with React 19's scheduler
than Jest's implementation.

**Why @testing-library/react v16:**
React 19 changed how `act()` wrapping works internally. v14/v15 use the
React 18 `act()` path and produce console warnings + instability on every
render. v16 was released specifically for React 19 support and uses
`react-dom/client` `createRoot` correctly.

**Why @vitest/coverage-v8 over istanbul:**
V8's built-in instrumentation has zero overhead. Istanbul adds a transform
pass for branch counting. For a codebase of this size the difference is
significant. V8 coverage works natively with TypeScript source maps.

**Why jsdom over happy-dom:**
`happy-dom` is faster but has incomplete DOM API coverage. Real components
in this codebase use `ResizeObserver`, `Range`, clipboard APIs — all stable
in `jsdom@26`, still missing in `happy-dom`.

### E2E · Smoke · Browser API Testing → **Playwright**

Single tool covering all three layers:

- Full browser flows (Chromium Phase 3, + Firefox/WebKit in Phase 4)
- API-level smoke via `APIRequestContext` (no browser, pure HTTP)
- `webServer` integration starts Next.js before tests automatically

Playwright's App Router support is first-class. Cypress has no built-in API
testing and its component testing story for App Router is significantly worse.

### Performance (page load) → **Lighthouse CI (`@lhci/cli`)**

Integrates with GitHub Actions natively. Runs Lighthouse headlessly, averages
multiple runs, and supports `"warn"` assertion level — which logs but never
fails the check. This is the only performance tool that satisfies the
warn-only constraint exactly without script workarounds.

### Performance (load) → **k6**

k6 is a Go binary (not npm). Node-based load runners (artillery, autocannon)
contend for the same event loop as the application under test, distorting
results. k6 runs in isolation. Phase 3 uses 1 VU / 1 iteration as
infrastructure scaffold — real load profiles come in Phase 4.

---

## Folder Structure

```
rihlaah-web/
├── tests/                               # Vitest tests
│   ├── setup.ts                         # jest-dom + Next.js mocks
│   ├── unit/
│   │   └── utils.test.ts                # formatDate, cn, generateId
│   ├── integration/
│   │   └── api-error.test.ts            # apiError + API_ERRORS
│   ├── api/
│   │   └── health.test.ts               # GET /api/health handler
│   ├── ui/
│   │   └── InputField.test.tsx          # render + userEvent
│   └── regression/
│       └── InputField.snapshot.test.tsx # HTML snapshot
│
├── e2e/                                 # Playwright
│   ├── smoke/
│   │   └── homepage.spec.ts             # API-level reachability
│   └── flows/
│       └── homepage.spec.ts             # Browser: / → /login redirect
│
├── perf/
│   └── scripts/
│       └── load.js                      # k6: 1 VU, 1 iteration
│
├── .lhci/
│   └── lighthouserc.json                # Lighthouse CI warn-only config
│
├── scripts/
│   └── check-coverage.mjs               # Coverage threshold warning script
│
├── .github/workflows/
│   └── ci-test.yml                      # New CI pipeline (Phase 3)
│
├── app/api/health/
│   └── route.ts                         # New: minimal health endpoint
│
├── vitest.config.ts                     # New
└── playwright.config.ts                 # New
```

**Phase 5 note:** When `src/` migration happens, only two config lines change:

- `vitest.config.ts` alias: `'@': '.'` → `'@': './src'`
- `playwright.config.ts`: update helper import paths if any

`tests/`, `e2e/`, `perf/` stay at root alongside `src/`.

---

## Package.json Additions

### New devDependencies

```json
"@lhci/cli": "^0.14.0",
"@testing-library/jest-dom": "^6.6.3",
"@testing-library/react": "^16.3.0",
"@testing-library/user-event": "^14.5.2",
"@vitejs/plugin-react": "^4.4.1",
"@vitest/coverage-v8": "^3.2.0",
"@vitest/ui": "^3.2.0",
"@playwright/test": "^1.52.0",
"jsdom": "^26.1.0",
"vitest": "^3.2.0"
```

k6 is a Go binary — installed in CI via apt, not npm.

### New Scripts

```json
"test":             "vitest run",
"test:watch":       "vitest",
"test:unit":        "vitest run tests/unit",
"test:integration": "vitest run tests/integration",
"test:api":         "vitest run tests/api",
"test:ui":          "vitest run tests/ui",
"test:regression":  "vitest run tests/regression",
"test:coverage":    "vitest run --coverage",
"test:e2e":         "playwright test",
"test:e2e:ui":      "playwright test --ui",
"test:smoke":       "playwright test e2e/smoke",
"test:perf":        "k6 run perf/scripts/load.js",
"test:lhci":        "lhci autorun",
"test:all":         "pnpm test:coverage && pnpm test:e2e",
"test:ci":          "vitest run --reporter=verbose --coverage && node scripts/check-coverage.mjs"
```

---

## Config Files

### `vitest.config.ts`

```typescript
import path from 'path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Phase 5 TODO: Change alias from '.' to './src' after src/ migration.

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['node_modules', '.next', 'e2e', 'perf'],
    coverage: {
      provider: 'v8',
      include: ['lib/**/*.ts', 'components/**/*.{ts,tsx}', 'utils/**/*.ts', 'app/api/**/*.ts'],
      exclude: [
        'lib/types.ts',
        'lib/database.ts', // God file — Phase 6 concern
        'lib/email.ts', // Requires live Resend client
        '**/*.d.ts',
        '**/node_modules/**',
      ],
      reporter: ['text', 'json', 'html'],
      reportsDirectory: './coverage',
      // Phase 3: thresholds only warn via check-coverage.mjs — never fail here
      // Phase 4 TODO: Add thresholds block and remove continue-on-error from CI:
      // thresholds: { functions: 89, branches: 75, lines: 80, statements: 80 }
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
});
```

### `tests/setup.ts`

```typescript
import '@testing-library/jest-dom';

// Mock: next/navigation
// Prevents "useRouter must be used within Router" errors in jsdom.
// Phase 4 TODO: Replace with real test router for navigation flow tests.
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

// Mock: next/headers
// cookies() and headers() are Server Component APIs that don't
// exist in jsdom. Any module importing them throws without this.
// Phase 4 TODO: Expand with specific cookie values for auth tests.
vi.mock('next/headers', () => ({
  cookies: () => ({
    get: vi.fn(),
    getAll: vi.fn(() => []),
    set: vi.fn(),
    delete: vi.fn(),
    has: vi.fn(),
  }),
  headers: () => new Headers(),
}));
```

### `playwright.config.ts`

```typescript
import { defineConfig, devices } from '@playwright/test';

// Phase 4 TODO: Add Firefox and WebKit to projects array.
// Phase 4 TODO: Set fullyParallel: true once suite is stable.

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report', open: 'never' }]],
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // Phase 4 TODO:
    // { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    // { name: 'webkit',  use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
```

### `.lhci/lighthouserc.json`

```json
{
  "ci": {
    "collect": {
      "startServerCommand": "pnpm start",
      "startServerReadyPattern": "Ready on",
      "url": ["http://localhost:3000/login"],
      "numberOfRuns": 3,
      "settings": { "chromeFlags": "--no-sandbox --disable-gpu" }
    },
    "assert": {
      "preset": "lighthouse:no-pwa",
      "assertions": {
        "categories:performance": ["warn", { "minScore": 0.8 }],
        "categories:accessibility": ["warn", { "minScore": 0.8 }],
        "categories:best-practices": ["warn", { "minScore": 0.8 }],
        "categories:seo": ["warn", { "minScore": 0.8 }],
        "first-contentful-paint": ["warn", { "maxNumericValue": 3000 }],
        "largest-contentful-paint": ["warn", { "maxNumericValue": 4000 }],
        "total-blocking-time": ["warn", { "maxNumericValue": 600 }],
        "cumulative-layout-shift": ["warn", { "maxNumericValue": 0.15 }],
        "interactive": ["warn", { "maxNumericValue": 5000 }]
      }
    },
    "upload": { "target": "temporary-public-storage" }
  }
}
```

Phase 4 TODO: Change `"warn"` → `"error"` for performance and a11y.
Set stricter `maxNumericValue` thresholds based on Phase 3 baseline runs.

---

## New Source File: `app/api/health/route.ts`

```typescript
// Minimal health check endpoint for smoke tests and CI.
// Phase 4 TODO: Add database connectivity check.
import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({ status: 'ok' }, { status: 200 });
}
```

---

## Example Tests

### `tests/unit/utils.test.ts`

```typescript
import { describe, expect, it } from 'vitest';
import { cn, formatDate, formatTime, generateId } from '@/lib/utils';

// Phase 4 TODO: Add tests for all exported functions as utils grow.

describe('cn', () => {
  it('joins class strings', () => {
    expect(cn('foo', 'bar')).toBe('foo bar');
  });
  it('filters falsy values', () => {
    expect(cn('foo', undefined, false, 'bar')).toBe('foo bar');
  });
});

describe('formatDate', () => {
  it('formats a Date and includes the year', () => {
    const result = formatDate(new Date('2024-03-15T12:00:00.000Z'));
    expect(result).toContain('2024');
  });
  it('accepts an ISO string', () => {
    expect(formatDate('2024-01-01T00:00:00.000Z')).toContain('2024');
  });
});

describe('formatTime', () => {
  it('returns HH:MM pattern', () => {
    expect(formatTime(new Date('2024-03-15T14:30:00.000Z'))).toMatch(/\d{2}:\d{2}/);
  });
});

describe('generateId', () => {
  it('returns a non-empty string', () => {
    expect(typeof generateId()).toBe('string');
    expect(generateId().length).toBeGreaterThan(0);
  });
  it('returns unique values', () => {
    expect(generateId()).not.toBe(generateId());
  });
});
```

### `tests/integration/api-error.test.ts`

```typescript
import { describe, expect, it } from 'vitest';
import { API_ERRORS, apiError } from '@/lib/api-error';

// Phase 4 TODO: Add auth middleware integration tests after
// auth helpers are extracted into pure functions (Phase 5).

describe('API_ERRORS constants', () => {
  it('has an UNAUTHORIZED message', () => {
    expect(API_ERRORS.UNAUTHORIZED).toBe('Unauthorized');
  });
  it('has a RATE_LIMITED message', () => {
    expect(API_ERRORS.RATE_LIMITED).toMatch(/too many requests/i);
  });
});

describe('apiError()', () => {
  it('returns the correct HTTP status', async () => {
    expect(apiError('Bad request', 400).status).toBe(400);
  });
  it('returns JSON body with the error message', async () => {
    const body = await apiError('Unauthorized', 401).json();
    expect(body).toEqual({ error: 'Unauthorized' });
  });
  it('does not throw when an Error is passed', () => {
    expect(() => apiError(API_ERRORS.INTERNAL, 500, new Error('db'))).not.toThrow();
  });
});
```

### `tests/api/health.test.ts`

```typescript
import { describe, expect, it } from 'vitest';
import { GET } from '@/app/api/health/route';

// Phase 4 TODO: Add tests that mock Supabase and assert real health data.

describe('GET /api/health', () => {
  it('returns HTTP 200', async () => {
    expect((await GET()).status).toBe(200);
  });
  it('returns { status: "ok" }', async () => {
    expect(await (await GET()).json()).toEqual({ status: 'ok' });
  });
});
```

### `tests/ui/InputField.test.tsx`

```typescript
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import InputField from '@/components/ui/InputField';

// Phase 4 TODO: Add axe-core accessibility tests.

describe('InputField', () => {
  it('renders with a placeholder', () => {
    render(<InputField value="" onChange={vi.fn()} placeholder="Enter name" />);
    expect(screen.getByPlaceholderText('Enter name')).toBeInTheDocument();
  });
  it('calls onChange when typed', async () => {
    const spy = vi.fn();
    render(<InputField value="" onChange={spy} />);
    await userEvent.type(screen.getByRole('textbox'), 'a');
    expect(spy).toHaveBeenCalled();
  });
  it('is disabled when disabled prop is set', () => {
    render(<InputField value="" onChange={vi.fn()} disabled />);
    expect(screen.getByRole('textbox')).toBeDisabled();
  });
});
```

### `tests/regression/InputField.snapshot.test.tsx`

```typescript
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import InputField from '@/components/ui/InputField';

// When deliberately changing styles, run `vitest --update-snapshots`
// and commit the updated snapshot with the code change.
// Phase 4 TODO: Replace with Playwright visual regression screenshots.

describe('InputField snapshots', () => {
  it('matches snapshot: default state', () => {
    const { container } = render(
      <InputField value="" onChange={vi.fn()} placeholder="Naam" />,
    );
    expect(container.firstChild).toMatchSnapshot();
  });
  it('matches snapshot: disabled state', () => {
    const { container } = render(
      <InputField value="Read only" onChange={vi.fn()} disabled />,
    );
    expect(container.firstChild).toMatchSnapshot();
  });
});
```

### `e2e/smoke/homepage.spec.ts`

```typescript
import { expect, test } from '@playwright/test';

// Pure HTTP checks — no browser rendering, fast.
// Phase 4 TODO: Add smoke checks for authenticated routes.

test.describe('Smoke: application reachability', () => {
  test('GET /login returns 200', async ({ request }) => {
    expect((await request.get('/login')).status()).toBe(200);
  });

  test('GET /api/health returns 200 with status ok', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    expect((await res.json()).status).toBe('ok');
  });
});
```

### `e2e/flows/homepage.spec.ts`

```typescript
import { expect, test } from '@playwright/test';

// Phase 4 TODO: Add authenticated flows using stored session state.

test.describe('Homepage flow', () => {
  test('redirects unauthenticated user to /login', async ({ page }) => {
    await page.goto('/');
    await page.waitForURL('**/login', { timeout: 10_000 });
    expect(page.url()).toContain('/login');
  });

  test('login page loads without JS errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await page.goto('/login');
    await page.waitForLoadState('networkidle');
    if (errors.length > 0) {
      console.warn('[E2E smoke] Console errors on /login:', errors);
    }
    // Phase 4 TODO: assert errors.length === 0 strictly
  });
});
```

### `perf/scripts/load.js`

```javascript
// k6 load test — Phase 3: infrastructure scaffold.
// 1 VU, 1 iteration. Verify k6 is installed and the target is reachable.
//
// Phase 4 TODO: Replace options with real load profile:
//   stages: [{ duration: '30s', target: 10 }, { duration: '1m', target: 50 }]
//   Add thresholds: { http_req_duration: ['p(95)<500'] }
//
// Run: k6 run perf/scripts/load.js
// CI:  K6_BASE_URL=https://staging.rihlaah.com k6 run perf/scripts/load.js

import http from 'k6/http';
import { check } from 'k6';

const BASE_URL = __ENV.K6_BASE_URL || 'http://localhost:3000';

export const options = {
  vus: 1,
  iterations: 1,
  // Phase 4 TODO: Remove `|| true` and set real SLA targets
  thresholds: {
    http_req_duration: ['p(95)<2000 || true'],
    http_req_failed: ['rate<0.1 || true'],
  },
};

export default function () {
  const res = http.get(`${BASE_URL}/login`);
  check(res, {
    'login returns 200': (r) => r.status === 200,
    'response under 2s': (r) => r.timings.duration < 2000,
  });
}
```

---

## Coverage Warning Script: `scripts/check-coverage.mjs`

```javascript
// Reads coverage/coverage-summary.json and warns on unmet targets.
// ALWAYS exits 0 in Phase 3.
//
// Phase 4 TODO: Remove process.exit(0) and add:
//   if (hasUnmet) process.exit(1)
// That makes this script enforce thresholds in CI.

import { readFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const dir = dirname(fileURLToPath(import.meta.url));
const summaryPath = resolve(dir, '../coverage/coverage-summary.json');

const TARGETS = { functions: 89, branches: 75, lines: 80, statements: 80 };
const RESET = '\x1b[0m',
  GREEN = '\x1b[32m',
  YELLOW = '\x1b[33m',
  BOLD = '\x1b[1m';

function run() {
  console.log(`\n${BOLD}Coverage Thresholds (Phase 3 — warn only)${RESET}`);
  console.log('─'.repeat(50));

  let summary;
  try {
    summary = JSON.parse(readFileSync(summaryPath, 'utf-8')).total;
  } catch {
    console.log(
      `${YELLOW}⚠  No coverage-summary.json found. Run pnpm test:coverage first.${RESET}`,
    );
    process.exit(0); // Phase 4 TODO: Remove this line
    return;
  }

  let hasUnmet = false;
  for (const [metric, target] of Object.entries(TARGETS)) {
    const actual = summary[metric]?.pct ?? 0;
    const met = actual >= target;
    if (!met) hasUnmet = true;
    const color = met ? GREEN : YELLOW;
    const icon = met ? '✓' : '⚠';
    console.log(
      `  ${color}${icon}${RESET}  ${metric.padEnd(12)}: ${color}${actual.toFixed(1)}%${RESET} (target: ${target}%)`,
    );
  }

  console.log('─'.repeat(50));
  if (hasUnmet) {
    console.log(`\n${YELLOW}⚠  Some targets unmet — warn only in Phase 3.${RESET}`);
    console.log(`   ${BOLD}Phase 4 TODO${RESET}: Remove process.exit(0) below to enforce.\n`);
  } else {
    console.log(`\n${GREEN}✓  All coverage targets met.${RESET}\n`);
  }

  process.exit(0); // Phase 4 TODO: Remove this line
}

run();
```

---

## GitHub Actions: `.github/workflows/ci-test.yml`

```yaml
name: CI — Test Suite

on:
  pull_request:
    branches: [main, develop]
  # Phase 4 TODO: Add push trigger to main for post-merge tracking

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  quality:
    name: Lint & Type Check
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: rihlaah-web
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - uses: pnpm/action-setup@v4
        with: { version: 9 }
      - name: Get pnpm store
        id: cache
        run: echo "STORE_PATH=$(pnpm store path --silent)" >> $GITHUB_OUTPUT
      - uses: actions/cache@v4
        with:
          path: ${{ steps.cache.outputs.STORE_PATH }}
          key: ${{ runner.os }}-pnpm-${{ hashFiles('rihlaah-web/pnpm-lock.yaml') }}
          restore-keys: ${{ runner.os }}-pnpm-
      - run: pnpm install --frozen-lockfile
      - run: pnpm lint
      - run: pnpm type-check

  unit-tests:
    name: Unit / Integration / UI Tests
    runs-on: ubuntu-latest
    needs: quality
    defaults:
      run:
        working-directory: rihlaah-web
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - uses: pnpm/action-setup@v4
        with: { version: 9 }
      - name: Get pnpm store
        id: cache
        run: echo "STORE_PATH=$(pnpm store path --silent)" >> $GITHUB_OUTPUT
      - uses: actions/cache@v4
        with:
          path: ${{ steps.cache.outputs.STORE_PATH }}
          key: ${{ runner.os }}-pnpm-${{ hashFiles('rihlaah-web/pnpm-lock.yaml') }}
          restore-keys: ${{ runner.os }}-pnpm-
      - run: pnpm install --frozen-lockfile
      - name: Run tests with coverage
        # Phase 4 TODO: Remove continue-on-error
        continue-on-error: true
        run: pnpm test:coverage
        env:
          NEXT_PUBLIC_SUPABASE_URL: https://placeholder.supabase.co
          NEXT_PUBLIC_SUPABASE_ANON_KEY: placeholder
          SUPABASE_SERVICE_ROLE_KEY: placeholder
          NEXT_PUBLIC_SITE_URL: http://localhost:3000
      - name: Print coverage summary
        continue-on-error: true
        run: |
          if [ -f coverage/coverage-summary.json ]; then
            node -e "
              const t = require('./coverage/coverage-summary.json').total;
              console.log('Statements:', t.statements.pct + '%');
              console.log('Branches:  ', t.branches.pct + '%');
              console.log('Functions: ', t.functions.pct + '%');
              console.log('Lines:     ', t.lines.pct + '%');
            "
          fi
      - name: Check thresholds (warn only)
        continue-on-error: true
        run: node scripts/check-coverage.mjs
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: coverage-report
          path: rihlaah-web/coverage/
          retention-days: 14

  e2e-tests:
    name: E2E Tests (Chromium)
    runs-on: ubuntu-latest
    needs: quality
    defaults:
      run:
        working-directory: rihlaah-web
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - uses: pnpm/action-setup@v4
        with: { version: 9 }
      - name: Get pnpm store
        id: cache
        run: echo "STORE_PATH=$(pnpm store path --silent)" >> $GITHUB_OUTPUT
      - uses: actions/cache@v4
        with:
          path: ${{ steps.cache.outputs.STORE_PATH }}
          key: ${{ runner.os }}-pnpm-${{ hashFiles('rihlaah-web/pnpm-lock.yaml') }}
          restore-keys: ${{ runner.os }}-pnpm-
      - run: pnpm install --frozen-lockfile
      - run: pnpm exec playwright install chromium --with-deps
      - name: Run E2E (Chromium)
        # Phase 4 TODO: Remove continue-on-error, add Firefox/WebKit
        continue-on-error: true
        run: pnpm test:e2e --project=chromium
        env:
          NEXT_PUBLIC_SUPABASE_URL: ${{ secrets.NEXT_PUBLIC_SUPABASE_URL }}
          NEXT_PUBLIC_SUPABASE_ANON_KEY: ${{ secrets.NEXT_PUBLIC_SUPABASE_ANON_KEY }}
          NEXT_PUBLIC_SITE_URL: http://localhost:3000
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: playwright-report
          path: rihlaah-web/playwright-report/
          retention-days: 14
      - uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: playwright-traces
          path: rihlaah-web/test-results/
          retention-days: 7
```

---

## Coverage & Quality Thresholds

| Metric            | Phase 3 Target | Enforcement | Phase 4 Enforcement |
| ----------------- | -------------- | ----------- | ------------------- |
| Functions         | 89%            | Warn only   | CI fails            |
| Branches          | 75%            | Warn only   | CI fails            |
| Lines             | 80%            | Warn only   | CI fails            |
| Statements        | 80%            | Warn only   | CI fails            |
| Performance score | ≥ 0.80         | LHCI warn   | LHCI error          |
| Accessibility     | ≥ 0.80         | LHCI warn   | LHCI error          |
| LCP               | < 4000ms       | LHCI warn   | LHCI error          |
| TBT               | < 600ms        | LHCI warn   | LHCI error          |
| k6 p(95)          | < 2000ms       | `\|\| true` | Hard threshold      |

All Phase 3 thresholds are warn-only. The mechanism is `continue-on-error: true`
in CI jobs and `process.exit(0)` in `scripts/check-coverage.mjs`.

---

## Phase 4 Upgrade Checklist

Everything Phase 3 scaffolds intentionally, Phase 4 enforces:

- [ ] Remove `continue-on-error: true` from `unit-tests` and `e2e-tests` jobs
- [ ] Remove `process.exit(0)` from `scripts/check-coverage.mjs`, add `process.exit(1)` on failure
- [ ] Add `thresholds` block to `vitest.config.ts` `coverage` section
- [ ] Change all `.lhci/lighthouserc.json` assertions from `"warn"` to `"error"`
- [ ] Remove `|| true` from k6 threshold expressions
- [ ] Add Firefox and WebKit to `playwright.config.ts` projects
- [ ] Set `fullyParallel: true` in `playwright.config.ts`
- [ ] Add authenticated E2E flows using stored Playwright session state
- [ ] Add k6 load stages (10 → 50 VU ramp-up against staging URL)
- [ ] Add `push: { branches: [main] }` trigger to `ci-test.yml`

---

## PR Verification Checklist

Run these steps locally before opening the pull request. Every item must pass
or have a documented reason for failure.

### 1. Install

```bash
pnpm install
```

Confirm no peer-dependency errors or resolution conflicts in the output.

---

### 2. Vitest — unit, integration, API, UI, regression

```bash
pnpm test
```

**What to check:**

- All tests in `tests/` are discovered and run (currently 12 tests across 5 files)
- No import errors — confirms `@/` alias resolves correctly from `vitest.config.ts`
- No `vi.mock` errors — confirms `tests/setup.ts` is loaded
- Snapshots in `tests/regression/` are written to `tests/regression/__snapshots__/`

If a test fails, fix the test or the source before opening the PR.

---

### 3. Coverage report

```bash
pnpm test:coverage
```

**What to check:**

- `coverage/` directory is created
- `coverage/coverage-summary.json` exists (required by `check-coverage.mjs`)
- `coverage/index.html` opens in a browser and shows source file breakdown
- Run the warning script manually: `node scripts/check-coverage.mjs`
- Review the output — warnings are expected in Phase 3, but note any metric at 0%
  as that indicates a misconfiguration

---

### 4. TypeScript type check

```bash
pnpm type-check
```

**What to check:**

- Zero type errors
- Pay attention to any errors from the new test files (`tests/`, `e2e/`)
- If `vitest` types are missing, confirm `vitest.config.ts` has `globals: true`
  and `tsconfig.json` includes the `tests/` directory

---

### 5. Playwright install

```bash
pnpm exec playwright install chromium
```

Chromium must be installed before E2E tests can run. This only needs to be
done once per machine.

---

### 6. E2E smoke tests (requires running dev server)

```bash
# Terminal 1
pnpm dev

# Terminal 2 (after dev server is ready on :3000)
pnpm test:smoke
```

**What to check:**

- `GET /login` returns 200
- `GET /api/health` returns `{ status: "ok" }`
- If the dev server fails to start, check for missing env vars in `.env.local`
  (copy from `.env.example` and fill in Supabase placeholders)

---

### 7. E2E flow tests (requires running dev server)

```bash
pnpm test:e2e
```

**What to check:**

- Homepage redirects to `/login` for unauthenticated users
- Login page loads without console errors
- Playwright HTML report is generated in `playwright-report/`
- Open the report: `pnpm test:e2e:ui` (for interactive review)

---

### 8. Git log — confirm commit history is clean

```bash
git log --oneline main..HEAD
```

**What to check:**

- Each commit does exactly one thing (no "and" in commit messages)
- No debug files, `.env` files, or secrets accidentally staged
- The 13-commit sequence matches the plan in `docs/phase-3-testing-infra.md`

---

### 9. Files that must NOT be committed

```bash
git status
```

Confirm these are absent from the staging area:

- `.env` / `.env.local` — environment variables with real secrets
- `coverage/` — generated artifact, excluded by `.gitignore`
- `playwright-report/` — generated artifact
- `test-results/` — generated artifact
- `node_modules/` — dependencies

If any of these appear, add them to `.gitignore` before committing.

---

### Summary table

| Step       | Command                                 | Pass condition                |
| ---------- | --------------------------------------- | ----------------------------- |
| Install    | `pnpm install`                          | No errors                     |
| Unit tests | `pnpm test`                             | All tests pass                |
| Coverage   | `pnpm test:coverage`                    | Report generated              |
| Type check | `pnpm type-check`                       | Zero errors                   |
| PW install | `pnpm exec playwright install chromium` | No errors                     |
| Smoke      | `pnpm test:smoke`                       | /login 200, /api/health 200   |
| E2E        | `pnpm test:e2e`                         | Tests pass or fail gracefully |
| Git log    | `git log --oneline main..HEAD`          | 13 focused commits            |

---

## Commit Sequence

Following the feature-development rules (one thing per commit):

```
chore: add vitest, testing-library, playwright devDependencies
chore: add test scripts to package.json
feat: add vitest.config.ts with jsdom and v8 coverage
feat: add tests/setup.ts with jest-dom and next.js mocks
feat: add playwright.config.ts with chromium and webServer
feat: add app/api/health/route.ts minimal health endpoint
feat: scaffold tests/ folder structure
feat: scaffold e2e/ and perf/ folder structure
test: add unit tests for lib/utils.ts
test: add integration tests for lib/api-error.ts
test: add api tests for /api/health route handler
test: add ui tests for InputField component
test: add regression snapshots for InputField
test: add playwright smoke tests
test: add playwright homepage flow tests
feat: add k6 load test scaffold
feat: add .lhci/lighthouserc.json warn-only config
feat: add scripts/check-coverage.mjs warn-only script
ci: add .github/workflows/ci-test.yml
```
