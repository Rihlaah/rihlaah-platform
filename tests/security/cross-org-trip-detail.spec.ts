import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const ORG_A_TRIP_ID = '800b45bd-4a95-4803-8847-0efb8973f125';
const ORG_A_ORGANIZATION_ID = '5a415c4b-e327-4056-a504-7f3e55c7e19c';

const ORG_B_USER = {
  email: process.env.ORG_B_USER_EMAIL ?? 'khalil@regressietravell.nl',
  password: process.env.ORG_B_USER_PW ?? 'TempPassword123!',
};

async function loginAsOrgB(page: Page) {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'E-mailadres' }).fill(ORG_B_USER.email);
  await page.getByRole('textbox', { name: 'Wachtwoord' }).fill(ORG_B_USER.password);
  await page.getByRole('button', { name: 'Inloggen' }).click();
  await page.waitForURL(/dashboard/);
}

const DASHBOARD_REDIRECT_PATTERN =
  /\/dashboard(?:\/?$|\/organisator\/?$|\/organisator\/reizen\/?$)/;

async function expectNotFoundOrRedirect(page: Page): Promise<void> {
  const notFoundLocator = page.getByText(/niet gevonden|not found|geen toegang/i).first();

  await expect
    .poll(
      async () => {
        if (DASHBOARD_REDIRECT_PATTERN.test(page.url())) {
          return 'redirected';
        }
        if (await notFoundLocator.isVisible().catch(() => false)) {
          return 'not-found';
        }
        return 'pending';
      },
      { timeout: 15_000 },
    )
    .not.toBe('pending');
}

async function buildCookieHeader(page: Page): Promise<string> {
  const cookies = await page.context().cookies();
  return cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
}

test.describe('Cross-org access — trip detail (regression)', () => {
  test('foreign-org member is denied via the route', async ({ page }) => {
    await loginAsOrgB(page);
    await page.goto(`/dashboard/organisator/reizen/${ORG_A_TRIP_ID}`);
    await expectNotFoundOrRedirect(page);
  });

  test('foreign-org member is denied via the dashboard API', async ({ page, request }) => {
    await loginAsOrgB(page);

    const response = await request.get(`/api/trips/${ORG_A_TRIP_ID}/dashboard`, {
      headers: { cookie: await buildCookieHeader(page) },
    });

    expect([401, 403, 404]).toContain(response.status());

    if (response.ok()) {
      const body = await response.json();
      expect(body.organization_id).not.toBe(ORG_A_ORGANIZATION_ID);
    }
  });

  test('foreign-org member is denied for room-occupancy, medical-needs, schedule', async ({
    page,
    request,
  }) => {
    await loginAsOrgB(page);
    const cookieHeader = await buildCookieHeader(page);

    for (const path of [
      `/api/trips/${ORG_A_TRIP_ID}/room-occupancy`,
      `/api/trips/${ORG_A_TRIP_ID}/medical-needs`,
      `/api/trips/${ORG_A_TRIP_ID}/schedule`,
    ]) {
      const response = await request.get(path, { headers: { cookie: cookieHeader } });
      expect(
        [401, 403, 404],
        `${path} must reject foreign-org caller, got ${response.status()}`,
      ).toContain(response.status());
    }
  });
});
