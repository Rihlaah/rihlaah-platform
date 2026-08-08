import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

// Session-integrity regression for Trello #108: pressing browser Back on
// /dashboard/organisator/meldingen bounced a signed-in organizer to /login.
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

test.describe('Organizer meldingen — back-navigation (regression #108)', () => {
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
});
