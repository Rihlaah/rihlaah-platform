// eslint-disable-next-line no-restricted-imports -- test-only service-role client for provisioning/cleanup; mirrors src/lib/supabase/admin.ts
import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';

import type { Page } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';

// Only run the live provisioning test when we're pointed at a real Supabase project on purpose:
// it creates/deletes rows (auth.users, public.users, public.subscription_plans) in whatever
// project SUPABASE_SERVICE_ROLE_KEY resolves to. CI wires the develop project's secrets in;
// locally, set ALLOW_LIVE_ADMIN_SPEC=1 only against a disposable project. Mirrors
// tests/security/admin-organisaties.spec.ts.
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
        'Missing Supabase environment variables for the live admin-subscription-plans spec.',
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
  return `E2eCard47-${randomSegment}-${Date.now().toString(36)}!`;
}

async function login(page: Page, credentials: { email: string; password: string }): Promise<void> {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'E-mailadres' }).fill(credentials.email);
  await page.getByRole('textbox', { name: 'Wachtwoord' }).fill(credentials.password);
  await page.getByRole('button', { name: 'Inloggen' }).click();
  await page.waitForURL(/dashboard/);
}

interface CreatedPlanRow {
  id: string;
  name: string;
  price: number;
  price_per_pax: number;
  organizers: number;
  active_trips: number;
  email_support: string;
  support_24_7: boolean;
}

test.describe
  .serial('Admin subscription plan creation — live happy path (writes to the shared Supabase project)', () => {
  test.skip(
    !LIVE_ADMIN_SPEC_ENABLED,
    'Live admin-provisioning test: only runs in CI (CI=true) or locally with ALLOW_LIVE_ADMIN_SPEC=1, ' +
      'and requires a real SUPABASE_SERVICE_ROLE_KEY + NEXT_PUBLIC_SUPABASE_URL — it creates and ' +
      'deletes rows (auth.users, public.users, public.subscription_plans) in the target Supabase project.',
  );

  const adminCredentials = {
    email: `e2e-card47-admin-${Date.now()}@example.com`,
    password: generateStrongPassword(),
  };

  let adminAuthUserId: string | undefined;
  let adminDbUserId: string | undefined;
  let createdPlanId: string | undefined;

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

    const { data: userRow, error: userError } = await supabaseAdmin
      .from('users')
      .insert({
        auth_user_id: adminAuthUserId,
        email: adminCredentials.email,
        role: ['admin'],
        status: 'active',
        first_name: 'E2E',
        last_name: 'Card47Admin',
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
    // never skips the rest. Never delete by name pattern — only by captured ids.
    if (createdPlanId) {
      const { error } = await supabaseAdmin
        .from('subscription_plans')
        .delete()
        .eq('id', createdPlanId);
      if (error) {
        console.error(
          '[admin-subscription-plans.spec] failed to delete e2e subscription plan:',
          error.message,
        );
      }
    }

    if (adminDbUserId) {
      const { error } = await supabaseAdmin.from('users').delete().eq('id', adminDbUserId);
      if (error) {
        console.error(
          '[admin-subscription-plans.spec] failed to delete e2e admin users row:',
          error.message,
        );
      }
    }

    if (adminAuthUserId) {
      const { error } = await supabaseAdmin.auth.admin.deleteUser(adminAuthUserId);
      if (error) {
        console.error(
          '[admin-subscription-plans.spec] failed to delete e2e admin auth user:',
          error.message,
        );
      }
    }
  });

  test('admin creates a new subscription plan with correct fields (TC-ADMIN-07)', async ({
    page,
  }) => {
    await login(page, adminCredentials);
    await page.goto('/dashboard/admin/abonnementen/plan/nieuw');

    const planName = `E2E Card47 Enterprise ${Date.now()}`;

    // Naam/Prijs/etc. labels are siblings of their inputs (no htmlFor/id), so target by
    // placeholder instead — each field's placeholder is unique on this form. The two
    // 24/7-support radios ARE label-wrapped, so getByRole('radio', { name }) works for those.
    await page.getByPlaceholder('Bijv. Lite, Boost, Max').fill(planName);
    await page.getByPlaceholder('99.00').fill('499');
    await page.getByPlaceholder('0.00').fill('15');
    await page.getByPlaceholder('1 (of -1 voor onbeperkt)').fill('10');
    await page.getByPlaceholder('3 (of -1 voor onbeperkt)').fill('20');
    await page.getByPlaceholder('Bijv. 2 werkdagen, 1 werkdag, Priority').fill('Priority');
    await page.getByRole('radio', { name: 'Ja' }).check();

    await page.getByRole('button', { name: 'Plan aanmaken' }).click();

    // page.tsx handleSubmit(): on success it redirects to the plans list.
    await page.waitForURL(/\/dashboard\/admin\/abonnementen\/?$/);
    await expect(page.getByText(/fout opgetreden/i)).not.toBeVisible();

    const supabaseAdmin = getServiceRoleClient();
    const { data: planRow } = await supabaseAdmin
      .from('subscription_plans')
      .select(
        'id, name, price, price_per_pax, organizers, active_trips, email_support, support_24_7',
      )
      .eq('name', planName)
      .maybeSingle();

    const plan = planRow as CreatedPlanRow | null;
    // Capture the id for cleanup before any assertion below can throw — otherwise a failed
    // assertion would leak this row into the shared develop DB. This lookup has to come
    // before the UI assertions for the same reason: they can throw too.
    createdPlanId = plan?.id;

    // formatPrice() renders "€499" (no space, no decimals) — see AbonnementenPage.
    // Scope the price to this plan's own row: an unscoped getByText('€499') is a strict-mode
    // violation the moment any other plan shares the price — a leftover from an earlier
    // failed run, or a concurrent run against the same shared develop project.
    const planListRow = page.getByRole('row', { name: planName });
    await expect(planListRow).toBeVisible();
    await expect(planListRow.getByText('€499')).toBeVisible();

    expect(plan).not.toBeNull();
    expect(plan?.price).toBe(499);
    expect(plan?.price_per_pax).toBe(15);
    expect(plan?.organizers).toBe(10);
    expect(plan?.active_trips).toBe(20);
    expect(plan?.email_support).toBe('Priority');
    expect(plan?.support_24_7).toBe(true);
  });
});
