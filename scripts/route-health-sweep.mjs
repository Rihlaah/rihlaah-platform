#!/usr/bin/env node
// Route health sweep — Playwright script.
//
// Logs in, visits each route, and reports per-route:
//   - page load time
//   - console errors (filtered for Supabase / timeout patterns)
//   - any HTTP 5xx responses, with their URL
//
// Usage:
//   node scripts/route-health-sweep.mjs
//
// Environment (optional):
//   BASE_URL=http://localhost:3000   target dev server
//   EMAIL=musa@umrahtravell.nl       organiser login
//   PASSWORD=TempPassword123!
//   WAIT_AFTER_NAV_MS=8000           settle time after navigation
//
// Install once:  pnpm add -D @playwright/test && pnpm exec playwright install chromium

import { chromium } from 'playwright';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const EMAIL = process.env.EMAIL || 'musa@umrahtravell.nl';
const PASSWORD = process.env.PASSWORD || 'TempPassword123!';
const WAIT_AFTER_NAV_MS = Number(process.env.WAIT_AFTER_NAV_MS || 8000);

const ROUTES = [
  { path: '/dashboard/organisator', label: 'Organiser home' },
  { path: '/dashboard/organisator/reizen', label: 'Trips list' },
  { path: '/dashboard/organisator/reizen/nieuw', label: 'New trip wizard' },
  {
    path: '/dashboard/organisator/reizen/05ac477e-5af9-4d1d-a847-b8cfb0bb83e2',
    label: 'Trip detail (big, 43 pilgrims)',
  },
  {
    path: '/dashboard/organisator/reizen/b80ff3a5-575b-46ee-8406-98cc8b93350e',
    label: 'Trip detail (small)',
  },
  {
    path: '/dashboard/organisator/reizen/5f4790a3-1882-424c-8e15-a00527aa2c27',
    label: 'Trip detail (medium)',
  },
  {
    path: '/dashboard/organisator/reizen/05ac477e-5af9-4d1d-a847-b8cfb0bb83e2/kamerindeling/c606675c-1715-4e2e-b27d-c1661a2b22db',
    label: 'Kamerindeling (room assignment)',
  },
  { path: '/dashboard/organisator/pelgrims', label: 'Pilgrims list' },
  {
    path: '/dashboard/organisator/pelgrims/db7401ce-cc23-44bf-95fd-c89bb778c3b7',
    label: 'Pilgrim detail',
  },
  {
    path: '/dashboard/organisator/boekingen/kortingscodes',
    label: 'Discount codes',
  },
];

const TIMEOUT_PATTERNS = [
  /canceling statement due to statement timeout/i,
  /57014/i,
  /room assignments for accommodation/i,
  /Failed to load trip dashboard/i,
];

async function login(page) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('textbox', { name: 'E-mailadres' }).fill(EMAIL);
  await page.getByRole('textbox', { name: 'Wachtwoord' }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Inloggen' }).click();
  await page.waitForURL(/\/dashboard\//, { timeout: 15000 });
}

async function sweepRoute(page, route) {
  const consoleErrors = [];
  const failingRequests = [];
  const timeoutSignals = [];

  const onConsole = (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    consoleErrors.push(text);
    if (TIMEOUT_PATTERNS.some((re) => re.test(text))) timeoutSignals.push(text);
  };
  const onResponse = (response) => {
    if (response.status() >= 500) {
      failingRequests.push({ status: response.status(), url: response.url() });
    }
  };

  page.on('console', onConsole);
  page.on('response', onResponse);

  const start = Date.now();
  try {
    await page.goto(`${BASE_URL}${route.path}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(WAIT_AFTER_NAV_MS);
  } catch (err) {
    consoleErrors.push(`navigation: ${err.message}`);
  }
  const elapsed = Date.now() - start;

  page.off('console', onConsole);
  page.off('response', onResponse);

  return { route, elapsed, consoleErrors, failingRequests, timeoutSignals };
}

function formatRow({ route, elapsed, consoleErrors, failingRequests, timeoutSignals }) {
  const pass = consoleErrors.length === 0 && failingRequests.length === 0;
  const status = pass ? 'PASS' : timeoutSignals.length > 0 ? 'TIMEOUT' : 'FAIL';
  const lines = [
    `[${status}] ${elapsed.toString().padStart(5)}ms  ${route.path}  (${route.label})`,
  ];
  for (const r of failingRequests) lines.push(`        ${r.status}  ${r.url}`);
  for (const e of consoleErrors.slice(0, 3)) lines.push(`        console: ${e.slice(0, 200)}`);
  return lines.join('\n');
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    console.log(`▶ Logging in as ${EMAIL} at ${BASE_URL}`);
    await login(page);

    const results = [];
    for (const route of ROUTES) {
      const result = await sweepRoute(page, route);
      console.log(formatRow(result));
      results.push(result);
    }

    const passCount = results.filter(
      (r) => r.consoleErrors.length === 0 && r.failingRequests.length === 0,
    ).length;
    const timeoutCount = results.filter((r) => r.timeoutSignals.length > 0).length;
    const slowest = [...results].sort((a, b) => b.elapsed - a.elapsed)[0];

    console.log('\n=== Summary ===');
    console.log(`Routes tested:   ${results.length}`);
    console.log(`Passing:         ${passCount}`);
    console.log(`Timeout signals: ${timeoutCount}`);
    console.log(`Slowest:         ${slowest.elapsed}ms — ${slowest.route.path}`);

    const exitCode = results.some(
      (r) => r.consoleErrors.length > 0 || r.failingRequests.length > 0,
    )
      ? 1
      : 0;
    await browser.close();
    process.exit(exitCode);
  } catch (err) {
    console.error('sweep failed:', err);
    await browser.close();
    process.exit(2);
  }
}

main();
