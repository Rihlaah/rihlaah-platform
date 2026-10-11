// eslint-disable-next-line no-restricted-imports -- test-only service-role client for provisioning/cleanup; mirrors src/lib/supabase/admin.ts
import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';

import type { SupabaseClient } from '@supabase/supabase-js';

// Only run the live provisioning test when we're pointed at a real Supabase project on purpose:
// it creates/deletes rows (auth.users, public.users) in whatever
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

test.describe
  .serial('Admin account is refused by the platform — subscription plans, live (writes to the shared Supabase project)', () => {
  test.skip(
    !LIVE_ADMIN_SPEC_ENABLED,
    'Live admin-provisioning test: only runs in CI (CI=true) or locally with ALLOW_LIVE_ADMIN_SPEC=1, ' +
      'and requires a real SUPABASE_SERVICE_ROLE_KEY + NEXT_PUBLIC_SUPABASE_URL — it creates and ' +
      'deletes rows (auth.users, public.users) in the target Supabase project.',
  );

  const adminCredentials = {
    email: `e2e-card47-admin-${Date.now()}@example.com`,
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

  // Card #279: creating subscription plans moved to the admin app (TC-ADMIN-07 lives there now).
  // The platform refuses the admin account; the platform admin code is deleted in Phase 5.3.
  test('admin is refused at login and cannot reach the subscription plan pages', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByRole('textbox', { name: 'E-mailadres' }).fill(adminCredentials.email);
    await page.getByRole('textbox', { name: 'Wachtwoord' }).fill(adminCredentials.password);
    await page.getByRole('button', { name: 'Inloggen' }).click();

    // getByRole('alert') also matches Next.js's route announcer (#__next-route-announcer__),
    // so scope to the one carrying our message.
    await expect(page.getByRole('alert').filter({ hasText: 'beheeromgeving' })).toBeVisible();

    await page.goto('/dashboard/admin/abonnementen/plan/nieuw');

    await expect(page).toHaveURL(/\/login/);
  });
});
