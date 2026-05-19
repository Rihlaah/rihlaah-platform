import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';

const BASE_URL = process.env.SECURITY_BASE_URL ?? 'http://localhost:3003';

const ORG_A_TRIP_ID = '800b45bd-4a95-4803-8847-0efb8973f125';
const ORG_A_ORGANIZATION_ID = '5a415c4b-e327-4056-a504-7f3e55c7e19c';

const ORG_B_USER = {
  email: process.env.ORG_B_USER_EMAIL ?? 'khalil@regressietravell.nl',
  password: process.env.ORG_B_USER_PW ?? 'TempPassword123!',
};

async function loginAsOrgB(page: Page) {
  await page.goto(`${BASE_URL}/login`);
  await page.getByRole('textbox', { name: 'E-mailadres' }).fill(ORG_B_USER.email);
  await page.getByRole('textbox', { name: 'Wachtwoord' }).fill(ORG_B_USER.password);
  await page.getByRole('button', { name: 'Inloggen' }).click();
  await page.waitForURL(/dashboard/);
}

test.describe('Cross-org access — trip detail (regression)', () => {
  test('foreign-org member is denied via the route', async ({ page }) => {
    await loginAsOrgB(page);

    const target = `${BASE_URL}/dashboard/organisator/reizen/${ORG_A_TRIP_ID}`;
    await page.goto(target);

    // Expected per docs/security/cross-org-access.md: not-found (preferred)
    // or forbidden (redirect to /dashboard with flash). Either is acceptable.
    const url = page.url();
    const notFoundShown =
      (await page.getByText(/niet gevonden|not found|geen toegang/i).count()) > 0;
    const redirectedToDashboard = /\/dashboard(?:\/?$|\/organisator\/?$)/.test(url);

    expect(notFoundShown || redirectedToDashboard).toBeTruthy();
  });

  test('foreign-org member is denied via the dashboard API', async ({ page, request }) => {
    await loginAsOrgB(page);

    const cookies = await page.context().cookies();
    const cookieHeader = cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');

    const response = await request.get(`${BASE_URL}/api/trips/${ORG_A_TRIP_ID}/dashboard`, {
      headers: { cookie: cookieHeader },
    });

    // Vulnerability: returns 200 with full trip body, including organization_id of Org A.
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

    const cookies = await page.context().cookies();
    const cookieHeader = cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');

    for (const path of [
      `/api/trips/${ORG_A_TRIP_ID}/room-occupancy`,
      `/api/trips/${ORG_A_TRIP_ID}/medical-needs`,
      `/api/trips/${ORG_A_TRIP_ID}/schedule`,
    ]) {
      const response = await request.get(`${BASE_URL}${path}`, {
        headers: { cookie: cookieHeader },
      });
      expect(
        [401, 403, 404],
        `${path} must reject foreign-org caller, got ${response.status()}`,
      ).toContain(response.status());
    }
  });
});
