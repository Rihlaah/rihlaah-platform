import { afterEach, describe, expect, it, vi } from 'vitest';

import { rihlaahFrom, rihlaahSenderAddress } from '@/lib/email/rihlaah-sender';

afterEach(() => vi.unstubAllEnvs());

describe('rihlaah sender', () => {
  it('sends from the production domain when nothing is configured', () => {
    vi.stubEnv('MAIL_SENDER_DOMAIN', undefined);
    expect(rihlaahSenderAddress()).toBe('notifications@mail.rihlaah.com');
  });

  it('treats a blank setting as not configured', () => {
    vi.stubEnv('MAIL_SENDER_DOMAIN', '  ');
    expect(rihlaahSenderAddress()).toBe('notifications@mail.rihlaah.com');
  });

  it('sends from the configured domain on develop and staging', () => {
    vi.stubEnv('MAIL_SENDER_DOMAIN', 'mail-test.rihlaah.com');
    expect(rihlaahFrom('Acme Reizen')).toBe('Acme Reizen <notifications@mail-test.rihlaah.com>');
  });
});
