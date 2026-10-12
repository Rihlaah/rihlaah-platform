// eslint-disable-next-line no-restricted-imports -- test-only service-role client for provisioning/cleanup; mirrors src/lib/supabase/admin.ts
import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';

import {
  callRoute,
  cookieHeader,
  DENIED_STATUSES,
  loginAs,
  ORG_A,
  ORG_A_ORGANIZER,
  ORG_B,
  ORG_B_ORGANIZER,
} from './helpers/cross-org';

import type { Page } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';

// Card #281 superseded card #279's "admin is refused at login" rule (the old
// admin-platform-refusal.spec.ts): an admin now logs in, picks an organization
// via a grant, and acts as that organization's organizer for the session.
//
// IMPORTANT: this spec requires the #281 backend migrations (the
// current_admin_org_session / start_admin_org_session / end_admin_org_session /
// list_organizations_for_admin_picker RPCs, and the policies that make a grant
// turn an admin into an organizer of exactly that org) to already be deployed
// to whichever Supabase project SUPABASE_SERVICE_ROLE_KEY / NEXT_PUBLIC_SUPABASE_URL
// point at. Without them, every test below fails at the picker or at the
// RPC call, not at the assertion -- that is a deployment-ordering problem,
// not a regression in this spec.
//
// Org A and Org B are the same card-#161 fixtures the rest of the cross-org
// suite uses (see ./helpers/cross-org.ts), identified by id. Their
// organizations.company_name values drift between environments (e.g. Org A
// is "Demo Travel" on develop), so the picker-visible names are resolved at
// runtime from the database in beforeAll rather than hardcoded here.

function isConfiguredSecret(value: string | undefined): boolean {
  return Boolean(value) && value !== 'placeholder';
}

const LIVE_ADMIN_SPEC_ENABLED =
  (process.env.CI === 'true' || process.env.ALLOW_LIVE_ADMIN_SPEC === '1') &&
  isConfiguredSecret(process.env.SUPABASE_SERVICE_ROLE_KEY) &&
  isConfiguredSecret(process.env.NEXT_PUBLIC_SUPABASE_URL);

let serviceRoleClient: SupabaseClient | undefined;

function getServiceRoleClient(): SupabaseClient {
  if (!serviceRoleClient) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceRoleKey) {
      throw new Error('Missing Supabase environment variables for the live admin-org-grant spec.');
    }
    serviceRoleClient = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return serviceRoleClient;
}

function generateStrongPassword(): string {
  const randomSegment = Math.random().toString(36).slice(2, 10);
  return `E2eCard281-${randomSegment}-${Date.now().toString(36)}!`;
}

/** Resolves an organization's picker-visible name from the database, by id. */
async function fetchCompanyName(organizationId: string): Promise<string> {
  const supabaseAdmin = getServiceRoleClient();
  const { data, error } = await supabaseAdmin
    .from('organizations')
    .select('company_name')
    .eq('id', organizationId)
    .single();
  if (error || !data) {
    throw new Error(
      `Failed to resolve company_name for organization ${organizationId}: ${error?.message}`,
    );
  }
  return data.company_name as string;
}

async function attemptLogin(
  page: Page,
  credentials: { email: string; password: string },
): Promise<void> {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'E-mailadres' }).fill(credentials.email);
  await page.getByRole('textbox', { name: 'Wachtwoord' }).fill(credentials.password);
  await page.getByRole('button', { name: 'Inloggen' }).click();
}

/** Picks an organization on an already-loaded /select-organization page. */
async function pickOrganization(page: Page, companyName: string): Promise<void> {
  await expect(page.getByRole('heading', { name: 'Kies een organisatie' })).toBeVisible();
  await page.getByText(companyName, { exact: true }).click();
  await page.getByRole('button', { name: 'Doorgaan' }).click();
  await page.waitForURL(/\/dashboard\/organisator/);
}

/**
 * Resolves once the organizer dashboard has fetched `organizationId`'s trips.
 * Register it BEFORE the navigation that triggers the fetch: the trips load
 * client-side after the URL settles, and until then the dashboard renders its
 * empty "Geen ... reizen gevonden" state, which would read as zero trips.
 */
async function waitForDashboardTrips(page: Page, organizationId: string): Promise<void> {
  await page.waitForResponse(
    (response) =>
      response.url().includes('/api/organizer/dashboard-trips') &&
      response.request().headers()['x-organization-id'] === organizationId &&
      response.ok(),
  );
}

/** Trip names visible on /dashboard/organisator (TripCard renders trip_name in an h3). */
async function visibleTripNames(page: Page, tripsLoaded: Promise<void>): Promise<string[]> {
  await tripsLoaded;
  await expect(page.getByText('Komende reizen', { exact: true })).toBeVisible();
  const headings = await page.getByRole('heading', { level: 3 }).allTextContents();
  return headings.map((heading) => heading.trim()).sort();
}

test.describe
  .serial('Admin acts as organizer via a grant — live (writes to the shared Supabase project)', () => {
  test.skip(
    !LIVE_ADMIN_SPEC_ENABLED,
    'Live admin-provisioning test: only runs in CI (CI=true) or locally with ALLOW_LIVE_ADMIN_SPEC=1, ' +
      'and requires a real SUPABASE_SERVICE_ROLE_KEY + NEXT_PUBLIC_SUPABASE_URL — it creates and ' +
      'deletes rows (auth.users, public.users) in the target Supabase project, and requires the ' +
      '#281 migrations already deployed there.',
  );

  // Each test runs up to two full browser logins (admin + the org's own organizer)
  // against the CI dev server, which takes ~27s on a warm run -- too close to the
  // default 30s budget.
  test.describe.configure({ timeout: 90_000 });

  const adminCredentials = {
    email: `e2e-card281-admin-${Date.now()}@example.com`,
    password: generateStrongPassword(),
  };

  let adminAuthUserId: string | undefined;
  let adminDbUserId: string | undefined;
  let orgACompanyName = '';
  let orgBCompanyName = '';

  test.beforeAll(async () => {
    if (!LIVE_ADMIN_SPEC_ENABLED) {
      return;
    }

    [orgACompanyName, orgBCompanyName] = await Promise.all([
      fetchCompanyName(ORG_A.organizationId),
      fetchCompanyName(ORG_B.organizationId),
    ]);

    const supabaseAdmin = getServiceRoleClient();

    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: adminCredentials.email,
      password: adminCredentials.password,
      email_confirm: true,
    });
    if (authError || !authData.user) {
      throw new Error(`Failed to provision e2e admin auth user: ${authError?.message}`);
    }
    adminAuthUserId = authData.user.id;

    // organization_id is nullable on public.users -- an admin's own row has
    // no organization until a grant assigns one (card #281's whole premise).
    const { data: userRow, error: userError } = await supabaseAdmin
      .from('users')
      .insert({
        auth_user_id: adminAuthUserId,
        email: adminCredentials.email,
        role: ['admin'],
        status: 'active',
        first_name: 'E2E',
        last_name: 'Card281Admin',
      })
      .select('id')
      .single();
    if (userError || !userRow) {
      throw new Error(`Failed to provision e2e admin users row: ${userError?.message}`);
    }
    adminDbUserId = userRow.id as string;
  });

  test.afterAll(async () => {
    if (!LIVE_ADMIN_SPEC_ENABLED) {
      return;
    }

    const supabaseAdmin = getServiceRoleClient();

    // End any grant the admin fixture still holds before deleting it, so a
    // failed test run doesn't leave a dangling admin_org_sessions row.
    if (adminAuthUserId) {
      const { error } = await supabaseAdmin.rpc('end_admin_org_session');
      if (error) {
        console.error('[admin-org-grant.spec] failed to end leftover admin grant:', error.message);
      }
    }

    // Each cleanup step checks its own captured id and reports its own error, so one failure
    // never skips the rest. Never delete by email/name pattern — only by captured ids.
    if (adminDbUserId) {
      const { error } = await supabaseAdmin.from('users').delete().eq('id', adminDbUserId);
      if (error) {
        console.error(
          '[admin-org-grant.spec] failed to delete e2e admin users row:',
          error.message,
        );
      }
    }

    if (adminAuthUserId) {
      const { error } = await supabaseAdmin.auth.admin.deleteUser(adminAuthUserId);
      if (error) {
        console.error(
          '[admin-org-grant.spec] failed to delete e2e admin auth user:',
          error.message,
        );
      }
    }
  });

  // (1) admin login lands on /select-organization.
  test('admin login lands on the org picker', async ({ page }) => {
    await attemptLogin(page, adminCredentials);

    await page.waitForURL(/\/select-organization/);
    await expect(page.getByRole('heading', { name: 'Kies een organisatie' })).toBeVisible();
  });

  // (2) picking Org A routes to /dashboard/organisator, shows only A's trips
  // (compared with ORG_A_ORGANIZER's own view), and the header shows the
  // "Rihlaah-beheerder" badge.
  test("picking Org A acts as Org A's organizer", async ({ page, browser }) => {
    const adminTripsLoaded = waitForDashboardTrips(page, ORG_A.organizationId);
    await attemptLogin(page, adminCredentials);
    await pickOrganization(page, orgACompanyName);

    await expect(page.getByText(/Rihlaah-beheerder/)).toBeVisible();
    const adminViewTrips = await visibleTripNames(page, adminTripsLoaded);

    const organizerContext = await browser.newContext();
    const organizerPage = await organizerContext.newPage();
    const organizerTripsLoaded = waitForDashboardTrips(organizerPage, ORG_A.organizationId);
    await loginAs(organizerPage, ORG_A_ORGANIZER);
    const organizerViewTrips = await visibleTripNames(organizerPage, organizerTripsLoaded);
    await organizerContext.close();

    expect(adminViewTrips).toEqual(organizerViewTrips);
  });

  // (3) the grant scopes the admin to Org A only -- Org B's resources are
  // denied exactly like the card-#161 cross-org suite denies a foreign
  // organizer, even though this caller is "acting as" an organizer at all.
  test('the grant does not reach into Org B', async ({ page, request }) => {
    await attemptLogin(page, adminCredentials);
    await pickOrganization(page, orgACompanyName);

    const cookie = await cookieHeader(page);

    const listStatus = await callRoute(
      request,
      {
        method: 'get',
        path: '/api/organizer/dashboard-trips',
        headers: { 'x-organization-id': ORG_B.organizationId },
      },
      cookie,
    );
    expect(DENIED_STATUSES, `Org B trip list got ${listStatus}`).toContain(listStatus);

    const detailStatus = await callRoute(
      request,
      { method: 'get', path: `/api/trips/${ORG_B.tripId}/dashboard` },
      cookie,
    );
    expect(DENIED_STATUSES, `Org B trip detail got ${detailStatus}`).toContain(detailStatus);
  });

  // (4) no synthetic users row is ever created for the admin -- Org A's own
  // team listing must never show it as a colleague.
  //
  // Deviation from the brief: the brief names this
  // "/dashboard/organisator/organisatoren" -- that path only has an
  // [organizerId] detail route in this codebase. The actual team list lives
  // on /dashboard/organisator/mijn-organisatie (confirmed via
  // src/app/dashboard/organisator/mijn-organisatie/page.tsx's useOrganizers
  // call and its "Geen organisatoren gevonden" empty state).
  test("Org A's team page lists no admin", async ({ page }) => {
    await attemptLogin(page, adminCredentials);
    await pickOrganization(page, orgACompanyName);

    await page.goto('/dashboard/organisator/mijn-organisatie');

    await expect(page.getByText(adminCredentials.email)).toHaveCount(0);
    await expect(page.getByText('Card281Admin')).toHaveCount(0);
  });

  // (5) "Organisatie wisselen" ends the Org A grant and sends the admin back
  // to the picker; picking Org B then acts as Org B's organizer instead.
  test('"Organisatie wisselen" switches the grant to Org B', async ({ page, browser }) => {
    await attemptLogin(page, adminCredentials);
    await pickOrganization(page, orgACompanyName);

    // "Organisatie wisselen" lives in the user menu behind the avatar button.
    await page.getByRole('button', { name: 'Gebruikersmenu' }).click();
    await page.getByRole('button', { name: /organisatie wisselen/i }).click();
    await page.waitForURL(/\/select-organization/);

    const adminTripsLoaded = waitForDashboardTrips(page, ORG_B.organizationId);
    await pickOrganization(page, orgBCompanyName);
    await expect(page.getByText(/Rihlaah-beheerder/)).toBeVisible();

    const adminViewTrips = await visibleTripNames(page, adminTripsLoaded);

    const organizerContext = await browser.newContext();
    const organizerPage = await organizerContext.newPage();
    const organizerTripsLoaded = waitForDashboardTrips(organizerPage, ORG_B.organizationId);
    await loginAs(organizerPage, ORG_B_ORGANIZER);
    const organizerViewTrips = await visibleTripNames(organizerPage, organizerTripsLoaded);
    await organizerContext.close();

    expect(adminViewTrips).toEqual(organizerViewTrips);
  });
});
