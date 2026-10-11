// eslint-disable-next-line no-restricted-imports -- test-only service-role client for provisioning/cleanup; mirrors src/lib/supabase/admin.ts
import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';

// Seeded organizer fixture, same as tests/security/cross-org-trip-detail.spec.ts. Not an admin,
// so it is also our "authenticated but forbidden" fixture for /api/admin/*.
const NON_ADMIN_USER = {
  email: process.env.ORG_B_USER_EMAIL ?? 'khalil@regressietravell.nl',
  password: process.env.ORG_B_USER_PW ?? 'TempPassword123!',
};

// Only run the live provisioning tests (C, D) when we're pointed at a real Supabase project on
// purpose: they create/delete rows (auth.users, public.users) in whatever
// project SUPABASE_SERVICE_ROLE_KEY resolves to. CI wires the develop project's secrets in;
// locally, set ALLOW_LIVE_ADMIN_SPEC=1 only against a disposable project.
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
      throw new Error(
        'Missing Supabase environment variables for the live admin-organisaties spec.',
      );
    }
    serviceRoleClient = createClient(url, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return serviceRoleClient;
}

function generateStrongPassword(): string {
  const randomSegment = Math.random().toString(36).slice(2, 10);
  return `E2eCard91-${randomSegment}-${Date.now().toString(36)}!`;
}

interface OrganizerPayload {
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  status: string;
}

interface OrganizationFields {
  company_name: string;
  email: string;
  city: string;
}

// Mirrors the full body src/app/dashboard/admin/organisaties/nieuw/page.tsx sends: the Zod
// schema (createOrganizationWithOrganizersSchema) requires every organization key to be present,
// even the ones the form leaves blank.
function buildCreateOrganizationBody(
  organization: OrganizationFields,
  organizers: OrganizerPayload[] = [],
) {
  return {
    organization: {
      ...organization,
      address: '',
      postal_code: '',
      phone: '',
      mobile: '',
      status: '',
      contactFirstName: '',
      contactLastName: '',
      contactMobile: '',
      contactEmail: '',
      iban: '',
      vatNumber: '',
      billingEmail: '',
      cocNumber: '',
      subscription_plan: '',
    },
    organizers,
  };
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

async function login(page: Page, credentials: { email: string; password: string }): Promise<void> {
  await attemptLogin(page, credentials);
  await page.waitForURL(/dashboard/);
}

test.describe('Admin organization creation — access control', () => {
  test('unauthenticated request cannot create an organization', async ({ request }) => {
    const response = await request.post('/api/admin/organisaties', {
      data: buildCreateOrganizationBody({
        company_name: 'E2E Card91 Unauth Probe',
        email: 'e2e-card91-unauth-probe@example.com',
        city: 'Amsterdam',
      }),
    });

    // src/middleware.ts handleUnauthenticated(): no session on an /api/* route -> 401 JSON,
    // before the route handler (and its own auth logic) ever runs.
    expect(response.ok()).toBe(false);
    expect(response.status()).toBe(401);
    const body = await response.json();
    expect(body.error).toBe('Unauthorized');
  });

  test('non-admin organizer cannot create an organization', async ({ page }) => {
    await login(page, NON_ADMIN_USER);

    // page.request shares the browser context's cookies, so this carries the organizer session.
    const response = await page.request.post('/api/admin/organisaties', {
      data: buildCreateOrganizationBody({
        company_name: 'E2E Card91 NonAdmin Probe',
        email: 'e2e-card91-nonadmin-probe@example.com',
        city: 'Amsterdam',
      }),
    });

    // src/middleware.ts closedAdminAreaResponse(): the admin area moved to the admin app
    // (card #279) and is closed to every platform account -> 403 JSON on /api/admin/*.
    expect(response.ok()).toBe(false);
    expect(response.status()).toBe(403);
    const body = await response.json();
    expect(body.error).toBe('Forbidden');
  });
});

test.describe
  .serial('Admin account is refused by the platform — live (writes to the shared Supabase project)', () => {
  test.skip(
    !LIVE_ADMIN_SPEC_ENABLED,
    'Live admin-provisioning test: only runs in CI (CI=true) or locally with ALLOW_LIVE_ADMIN_SPEC=1, ' +
      'and requires a real SUPABASE_SERVICE_ROLE_KEY + NEXT_PUBLIC_SUPABASE_URL — it creates and ' +
      'deletes rows (auth.users, public.users) in the target Supabase project.',
  );

  const adminCredentials = {
    email: `e2e-card91-admin-${Date.now()}@example.com`,
    password: generateStrongPassword(),
  };

  let adminAuthUserId: string | undefined;
  let adminDbUserId: string | undefined;

  test.beforeAll(async () => {
    if (!LIVE_ADMIN_SPEC_ENABLED) {
      return;
    }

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

    // organization_id is nullable on public.users — originally added as "organisatie_id uuid"
    // with no NOT NULL (rihlaah-backend/supabase/migrations/20240101_initial_schema.sql:4728)
    // and the rename to organization_id (20260506000001_standardize_to_american_english.sql:241)
    // didn't add one either — so the admin fixture doesn't need to belong to an organization.
    const { data: userRow, error: userError } = await supabaseAdmin
      .from('users')
      .insert({
        auth_user_id: adminAuthUserId,
        email: adminCredentials.email,
        role: ['admin'],
        status: 'active',
        first_name: 'E2E',
        last_name: 'Card91Admin',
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

    // Each cleanup step checks its own captured id and reports its own error, so one failure
    // never skips the rest. Never delete by email/name pattern — only by captured ids.
    if (adminDbUserId) {
      const { error } = await supabaseAdmin.from('users').delete().eq('id', adminDbUserId);
      if (error) {
        console.error(
          '[admin-organisaties.spec] failed to delete e2e admin users row:',
          error.message,
        );
      }
    }

    if (adminAuthUserId) {
      const { error } = await supabaseAdmin.auth.admin.deleteUser(adminAuthUserId);
      if (error) {
        console.error(
          '[admin-organisaties.spec] failed to delete e2e admin auth user:',
          error.message,
        );
      }
    }
  });

  // Card #279: admin accounts are blocked from the platform and use the admin app. Creating
  // organizations is an admin-app feature now; these specs assert the platform refuses the
  // admin instead (the platform admin code itself is deleted in Phase 5.3).
  test('admin is refused at login and pointed at the admin app', async ({ page }) => {
    await attemptLogin(page, adminCredentials);

    // getByRole('alert') also matches Next.js's route announcer (#__next-route-announcer__),
    // so scope to the one carrying our message.
    await expect(page.getByRole('alert').filter({ hasText: 'beheeromgeving' })).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('admin cannot open the admin pages after a refused login', async ({ page }) => {
    await attemptLogin(page, adminCredentials);
    await expect(page.getByRole('alert').filter({ hasText: 'beheeromgeving' })).toBeVisible();

    await page.goto('/dashboard/admin/organisaties/nieuw');

    await expect(page).toHaveURL(/\/login/);
  });
});
