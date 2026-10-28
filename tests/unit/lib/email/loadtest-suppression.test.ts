import { afterEach, describe, expect, it, vi } from 'vitest';

import { shouldSuppressEmail } from '@/lib/email/loadtest-suppression';

const SINK = 'delivered+lt-local-1926-3-12@resend.dev';
const FIXTURE_USER = 'lt-run-abc12-pilgrim-0001@loadtest.rihlaah.test';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('shouldSuppressEmail', () => {
  it('suppresses sink-only recipients on staging/preview', () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(shouldSuppressEmail(SINK)).toBe(true);
    expect(shouldSuppressEmail([SINK, 'delivered+lt-ci-123-1-1@resend.dev'])).toBe(true);
    expect(shouldSuppressEmail(`Booker <${SINK}>`)).toBe(true);
  });

  it('suppresses outside Vercel too (local development)', () => {
    vi.stubEnv('VERCEL_ENV', '');
    expect(shouldSuppressEmail(SINK)).toBe(true);
  });

  it('never suppresses in production', () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    expect(shouldSuppressEmail(SINK)).toBe(false);
    expect(shouldSuppressEmail([SINK])).toBe(false);
  });

  it('does not suppress when any recipient is a real address', () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(shouldSuppressEmail([SINK, 'pilgrim@example.com'])).toBe(false);
    expect(shouldSuppressEmail('pilgrim@example.com')).toBe(false);
  });

  it('does not suppress lookalike addresses or a missing recipient', () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(shouldSuppressEmail('delivered@resend.dev')).toBe(false);
    expect(shouldSuppressEmail('delivered+lt-x@resend.dev.evil.com')).toBe(false);
    expect(shouldSuppressEmail('delivered+lt-x@example.com')).toBe(false);
    expect(shouldSuppressEmail(undefined)).toBe(false);
    expect(shouldSuppressEmail([])).toBe(false);
  });

  it('suppresses use-case fixture users on non-production', () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(shouldSuppressEmail(FIXTURE_USER)).toBe(true);
    expect(shouldSuppressEmail('lt-run-abc12-vol-00042@loadtest.rihlaah.test')).toBe(true);
    expect(shouldSuppressEmail(`Guide <${FIXTURE_USER}>`)).toBe(true);
    expect(shouldSuppressEmail([FIXTURE_USER, SINK])).toBe(true);
  });

  it('matches fixture users case-insensitively', () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(shouldSuppressEmail('LT-Run-ABC12-Admin-0001@LoadTest.Rihlaah.TEST')).toBe(true);
  });

  it('does not suppress a mixed list of fixture and real recipients', () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(shouldSuppressEmail([FIXTURE_USER, 'pilgrim@example.com'])).toBe(false);
  });

  it('does not suppress lookalike fixture domains', () => {
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(shouldSuppressEmail('lt-x@loadtest.rihlaah.test.evil.com')).toBe(false);
    expect(shouldSuppressEmail('lt-x@evil-loadtest.rihlaah.test')).toBe(false);
    expect(shouldSuppressEmail('x@loadtest.rihlaah.test')).toBe(false);
  });

  it('never suppresses fixture users in production', () => {
    vi.stubEnv('VERCEL_ENV', 'production');
    expect(shouldSuppressEmail(FIXTURE_USER)).toBe(false);
  });
});
