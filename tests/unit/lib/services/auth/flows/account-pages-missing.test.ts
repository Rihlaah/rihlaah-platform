import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resendActivationByOrganizer } from '@/lib/activation/activation-api';
import { activationErrorMessage } from '@/lib/activation/activation-messages';
import { translatorFor } from '@/lib/i18n/server/translator';
import { flowFailureText } from '@/lib/services/auth/flows/flow-failure-text';
import { sendPasswordReset } from '@/lib/services/auth/flows/staff-password-reset-client';

// Card #819: both staff mails answer 409 `account_pages_missing` for a login whose app has no
// account pages. Staff are told that, not a generic error.

vi.mock('@/lib/supabase/client', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } },
}));

const TEXTS = [
  ['nl', "geen accountpagina's ingesteld voor deze app"],
  ['en', 'no account pages are set up for this app'],
  ['ar', 'لم يتم إعداد صفحات الحساب لهذا التطبيق'],
] as const;

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.supabase.test');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({ success: false, error_code: 'account_pages_missing' }, { status: 409 }),
    ),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe.each(TEXTS)('account pages missing (%s)', (locale, text) => {
  it('is said for a staff password reset', async () => {
    const result = await sendPasswordReset({ table: 'pilgrims', id: 'p-1' });
    const translate = await translatorFor(locale, 'auth');

    expect(result.ok).toBe(false);
    expect(!result.ok && flowFailureText(translate, result)).toContain(text);
  });

  it('is said for a staff activation resend', async () => {
    const result = await resendActivationByOrganizer({
      userId: 'u-1',
      organizationId: 'org-1',
      accessToken: 't',
    });
    const translate = await translatorFor(locale, 'auth');

    expect(result).toMatchObject({ ok: false, errorCode: 'account_pages_missing' });
    expect(!result.ok && activationErrorMessage(result.errorCode, translate)).toContain(text);
  });
});
