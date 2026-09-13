import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

// Session-integrity regression for Trello #108: pressing browser Back on
// /dashboard/organisator/meldingen bounced a signed-in organizer to /login.
// The same racy guard lived on every other dashboard page, so the assertions
// below run against a spread of them, not just meldingen.
//
// This lives in the security suite because that is the only Playwright config
// wired with real Supabase credentials and run on every PR — tests/e2e still
// documents authenticated flows as unimplemented. It reuses the same
// develop-environment organizer the cross-org suite logs in as.

const ORGANIZER_USER = {
  email: process.env.ORG_B_USER_EMAIL ?? 'khalil@regressietravell.nl',
  password: process.env.ORG_B_USER_PW ?? 'TempPassword123!',
};

const ORGANIZER_DASHBOARD_PATH = '/dashboard/organisator';
const MELDINGEN_PATH = '/dashboard/organisator/meldingen';

/**
 * One page per shape the old guard came in: the `useCurrentUser` list guard, a
 * detail page, a page whose guard lived in an extracted hook, and the page the
 * bug was reported on.
 */
const GUARDED_PATHS = [
  MELDINGEN_PATH,
  '/dashboard/organisator/pelgrims',
  '/dashboard/organisator/reizen',
  '/dashboard/organisator/boekingen/overzicht',
  '/dashboard/organisator/begeleiders',
  '/dashboard/organisator/profiel',
];

/** How long a guard bounce needs to be absent before we call the URL settled. */
const SETTLE_MS = 2_000;

async function loginAsOrganizer(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'E-mailadres' }).fill(ORGANIZER_USER.email);
  await page.getByRole('textbox', { name: 'Wachtwoord' }).fill(ORGANIZER_USER.password);
  await page.getByRole('button', { name: 'Inloggen' }).click();
  await page.waitForURL(/\/dashboard/);
}

function currentPath(page: Page): string {
  return new URL(page.url()).pathname;
}

/**
 * The bug was an *async* redirect: the right page rendered, then a racy client
 * guard navigated away a tick later. Asserting the URL once would pass on the
 * broken build, so we also require it to hold still.
 */
async function expectSettledOn(page: Page, expectedPath: string): Promise<void> {
  await expect.poll(() => currentPath(page), { timeout: 15_000 }).toBe(expectedPath);
  await page.waitForTimeout(SETTLE_MS);
  expect(currentPath(page)).toBe(expectedPath);
}

test.describe('Dashboard back-navigation (regression #108)', () => {
  test('Back from meldingen returns to the organizer dashboard and stays there', async ({
    page,
  }) => {
    await loginAsOrganizer(page);
    await expectSettledOn(page, ORGANIZER_DASHBOARD_PATH);

    await page.goto(MELDINGEN_PATH);
    await expectSettledOn(page, MELDINGEN_PATH);

    await page.goBack();
    await expectSettledOn(page, ORGANIZER_DASHBOARD_PATH);

    await page.goForward();
    await expectSettledOn(page, MELDINGEN_PATH);
  });

  test('reloading meldingen keeps the organizer on meldingen', async ({ page }) => {
    await loginAsOrganizer(page);
    await page.goto(MELDINGEN_PATH);
    await expectSettledOn(page, MELDINGEN_PATH);

    await page.reload();
    await expectSettledOn(page, MELDINGEN_PATH);
  });

  // One login for the whole sweep: each iteration re-enters from the dashboard,
  // so the entry Back must land on is always the dashboard.
  test('Back never lands on /login from any guarded dashboard page', async ({ page }) => {
    test.slow();
    await loginAsOrganizer(page);

    for (const path of GUARDED_PATHS) {
      await test.step(`Back from ${path}`, async () => {
        await page.goto(ORGANIZER_DASHBOARD_PATH);
        await expectSettledOn(page, ORGANIZER_DASHBOARD_PATH);

        await page.goto(path);
        await expectSettledOn(page, path);

        await page.goBack();
        await expectSettledOn(page, ORGANIZER_DASHBOARD_PATH);
      });
    }
  });
});
