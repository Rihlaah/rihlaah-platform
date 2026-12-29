import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #703: the language a signed-out booker saw is kept on the login the
// booker gets when the profile is completed (user_locales.last_resolved_locale,
// written with the service role). A custom template page is Dutch because the
// organisation forces it, not because the booker chose it: nothing is kept.

const state = vi.hoisted(() => ({
  language: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestLanguage: state.language,
}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: () => ({ upsert: state.upsert }) }),
}));

const { rememberBookerLanguage } = await import('@/lib/i18n/server/booker-language');

const AUTH_USER_ID = 'auth-user-1';

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  state.language.mockReset().mockResolvedValue({ locale: 'ar', forceDutch: false });
  state.upsert.mockReset().mockResolvedValue({ error: null });
});

describe('rememberBookerLanguage', () => {
  it('keeps the language of a default public page as last resolved language', async () => {
    await rememberBookerLanguage(AUTH_USER_ID);

    expect(state.upsert).toHaveBeenCalledWith(
      {
        auth_user_id: AUTH_USER_ID,
        last_resolved_locale: 'ar',
        updated_at: expect.any(String),
      },
      { onConflict: 'auth_user_id' },
    );
  });

  it('never writes the preferred language', async () => {
    await rememberBookerLanguage(AUTH_USER_ID);

    const [row] = state.upsert.mock.calls[0] as [Record<string, unknown>];
    expect(row).not.toHaveProperty('preferred_locale');
  });

  it('keeps nothing for a custom template page, which is Dutch by force', async () => {
    state.language.mockResolvedValue({ locale: 'nl', forceDutch: true });

    await rememberBookerLanguage(AUTH_USER_ID);

    expect(state.upsert).not.toHaveBeenCalled();
  });

  it('keeps nothing without a login', async () => {
    await rememberBookerLanguage(null);

    expect(state.upsert).not.toHaveBeenCalled();
  });

  it('never throws when the language of the request is unknown', async () => {
    state.language.mockRejectedValue(new Error('no request scope'));

    await expect(rememberBookerLanguage(AUTH_USER_ID)).resolves.toBeUndefined();
    expect(state.upsert).not.toHaveBeenCalled();
  });

  it('never throws when the write fails', async () => {
    state.upsert.mockResolvedValue({ error: { code: '42501' } });

    await expect(rememberBookerLanguage(AUTH_USER_ID)).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalled();
  });
});
