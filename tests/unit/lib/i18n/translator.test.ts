import { describe, expect, it, vi } from 'vitest';

// Card #703: route handlers, services and e-mails translate through one
// helper; it does not depend on the next-intl plugin alias, so it works in
// every server context and in tests.

const resolveMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/i18n/server/request-app-locale', () => ({
  resolveRequestAppLocale: resolveMock,
}));

const { getRequestTranslator, translatorFor } = await import('@/lib/i18n/server/translator');

describe('translatorFor', () => {
  it('translates a namespace in the given language', async () => {
    const translate = await translatorFor('ar', 'auth.login');

    expect(translate('submit')).toBe('تسجيل الدخول');
  });

  it('translates full keys without a namespace', async () => {
    const translate = await translatorFor('ar');

    expect(translate('common.language.label')).toBe('اللغة');
  });
});

describe('getRequestTranslator', () => {
  it('uses the language of the current request', async () => {
    resolveMock.mockResolvedValue('en');

    const translate = await getRequestTranslator('auth.login');

    expect(translate('submit')).toBe('Sign in');
  });
});
