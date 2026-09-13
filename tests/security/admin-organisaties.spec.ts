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
// purpose: they create/delete rows (auth.users, public.users, public.organizations) in whatever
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

async function login(page: Page, credentials: { email: string; password: string }): Promise<void> {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'E-mailadres' }).fill(credentials.email);
  await page.getByRole('textbox', { name: 'Wachtwoord' }).fill(credentials.password);
  await page.getByRole('button', { name: 'Inloggen' }).click();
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

    // src/middleware.ts handleForbiddenAdmin(): authenticated but role !includes('admin') on an
    // /api/* route -> 403 JSON.
    expect(response.ok()).toBe(false);
    expect(response.status()).toBe(403);
    const body = await response.json();
    expect(body.error).toBe('Forbidden');
  });
});

test.describe
  .serial('Admin organization creation — live happy path (writes to the shared Supabase project)', () => {
  test.skip(
    !LIVE_ADMIN_SPEC_ENABLED,
    'Live admin-provisioning test: only runs in CI (CI=true) or locally with ALLOW_LIVE_ADMIN_SPEC=1, ' +
      'and requires a real SUPABASE_SERVICE_ROLE_KEY + NEXT_PUBLIC_SUPABASE_URL — it creates and ' +
      'deletes rows (auth.users, public.users, public.organizations) in the target Supabase project.',
  );

  const adminCredentials = {
    email: `e2e-card91-admin-${Date.now()}@example.com`,
    password: generateStrongPassword(),
  };

  let adminAuthUserId: string | undefined;
  let adminDbUserId: string | undefined;
  let createdOrganizationId: string | undefined;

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
    if (createdOrganizationId) {
      const { error } = await supabaseAdmin
        .from('organizations')
        .delete()
        .eq('id', createdOrganizationId);
      if (error) {
        console.error(
          '[admin-organisaties.spec] failed to delete e2e organization:',
          error.message,
        );
      }
    }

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

  test('admin can create an organization without organizers (live happy path)', async ({
    page,
  }) => {
    await login(page, adminCredentials);
    await page.goto('/dashboard/admin/organisaties/nieuw');

    const companyName = `E2E Card91 ${Date.now()}`;

    // The Bedrijfsnaam/E-mailadres/Stad labels aren't programmatically associated with their
    // inputs (sibling <label>, no htmlFor/id), and this form has three separate inputs whose
    // placeholder is literally "E-mailadres" (organization, contact, billing) — so
    // getByRole('textbox', { name }) is ambiguous here. Target the `name` attribute instead.
    await page.locator('input[name="company_name"]').fill(companyName);
    await page.locator('input[name="email"]').fill(`e2e-card91-org-${Date.now()}@example.com`);
    await page.locator('input[name="city"]').fill('Amsterdam');

    // Deliberately leave Status, organizers and subscription plan unselected — the form's
    // default state. The service must omit the empty status so the DB default ('pending')
    // applies instead of tripping organizations_status_check.
    await page.getByRole('button', { name: 'Opslaan' }).click();

    // page.tsx handleSave(): on a 2xx response it redirects to the organizations list and
    // never renders the error banner.
    await page.waitForURL(/\/dashboard\/admin\/organisaties\/?$/);
    await expect(page.getByText(/fout opgetreden|verplichte velden/i)).not.toBeVisible();

    // TC-ADMIN-01: the new organization must be visible in the admin list UI, not just the DB.
    await expect(page.getByText(companyName)).toBeVisible();

    const supabaseAdmin = getServiceRoleClient();
    const { data: organizationRow } = await supabaseAdmin
      .from('organizations')
      .select('id, status')
      .eq('company_name', companyName)
      .maybeSingle();

    expect(organizationRow).not.toBeNull();
    expect((organizationRow as { status: string } | null)?.status).toBe('pending');
    createdOrganizationId = (organizationRow as { id: string } | null)?.id;
  });

  test('creating organizers without a subscription plan is rejected with 422', async ({ page }) => {
    await login(page, adminCredentials);

    const rejectedCompanyName = `E2E Card91 Rejected ${Date.now()}`;
    const organizer: OrganizerPayload = {
      first_name: 'E2E',
      last_name: 'Organizer',
      email: `e2e-card91-organizer-${Date.now()}@example.com`,
      mobile: '',
      status: '',
    };

    const response = await page.request.post('/api/admin/organisaties', {
      data: buildCreateOrganizationBody(
        {
          company_name: rejectedCompanyName,
          email: `e2e-card91-rejected-${Date.now()}@example.com`,
          city: 'Amsterdam',
        },
        [organizer],
      ),
    });

    // organization-create-service.ts:330-334 rejects before creating any rows when organizers
    // are present but no subscription_plan is set.
    expect(response.status()).toBe(422);
    const body = await response.json();
    expect(body.error).toBe('Selecteer een abonnement om organisatoren te kunnen toevoegen.');

    const supabaseAdmin = getServiceRoleClient();
    const { data: rejectedOrganizationRows } = await supabaseAdmin
      .from('organizations')
      .select('id')
      .eq('company_name', rejectedCompanyName);
    expect(rejectedOrganizationRows ?? []).toHaveLength(0);
  });
});
