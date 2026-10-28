import { afterEach, describe, expect, it, vi } from 'vitest';

// Regression: importing the email client must not construct the Resend client
// at module-eval time. A previous version ran `new Resend(process.env.RESEND_API_KEY)`
// at import, which throws when the key is absent (e.g. the security-test CI env)
// and crashed SSR for every page whose module graph transitively reached this
// file — even pages that never send email.

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('email client lazy initialisation', () => {
  it('imports without throwing when RESEND_API_KEY is absent', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    vi.resetModules();

    await expect(import('@/lib/email/client')).resolves.toBeDefined();
  });

  it('throws only on first use when RESEND_API_KEY is absent', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    vi.resetModules();

    const { resend } = await import('@/lib/email/client');
    expect(() => resend.emails).toThrow('RESEND_API_KEY is not set');
  });

  it('resolves the client when RESEND_API_KEY is present', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test_key');
    vi.resetModules();

    const { resend } = await import('@/lib/email/client');
    expect(resend.emails).toBeDefined();
    expect(typeof resend.emails.send).toBe('function');
  });
});

describe('email client load-test suppression', () => {
  it('returns a no-op success for sink recipients on a non-production deployment', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test_key');
    vi.stubEnv('VERCEL_ENV', 'preview');
    vi.resetModules();

    const { resend } = await import('@/lib/email/client');
    const result = await resend.emails.send({
      from: 'a@b.nl',
      to: 'delivered+lt-run-1-1@resend.dev',
      subject: 's',
      html: '<p>x</p>',
    });

    expect(result.error).toBeNull();
    expect(result.data?.id).toBe('suppressed-loadtest');
  });
});
