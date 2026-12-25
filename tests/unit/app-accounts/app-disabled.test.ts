import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppDisabledError, isAppDisabled } from '@/lib/auth/app-disabled';
import { provisionAccount } from '@/lib/auth/provision-account';

// Card #819: the backend adds nobody to a company whose app is disabled. The stable code is
// `app_disabled`, from provision-account (409 or 422) or in the DETAIL of a database refusal.

vi.mock('server-only', () => ({}));

const INPUT = {
  email: 'a@example.test',
  organizationId: 'org-1',
  role: 'pilgrim',
  actorAuthUserId: null,
} as const;

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.co');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('isAppDisabled', () => {
  it.each([
    ['a database refusal', { code: '23514', details: 'app_disabled', message: 'check' }],
    ['a raised marker', { code: 'P0001', message: 'app_disabled' }],
    ['the platform error', new AppDisabledError()],
  ])('knows %s', (_what, error) => {
    expect(isAppDisabled(error)).toBe(true);
  });

  it.each([null, undefined, 'app_disabled', { code: '23514', details: 'role_mix' }])(
    'leaves %j alone',
    (error) => {
      expect(isAppDisabled(error)).toBe(false);
    },
  );
});

describe('provision-account refusing a disabled app', () => {
  it.each([
    [409, { error_code: 'app_disabled' }],
    [422, { error_code: 'app_disabled' }],
    [422, { error_code: 'invalid_request', detail: 'app_disabled' }],
  ])('is recognised from status %i %j', async (status, body) => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(body), { status }));

    const error = await provisionAccount(INPUT).catch((thrown: unknown) => thrown);

    expect(isAppDisabled(error)).toBe(true);
  });
});
