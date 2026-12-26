import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { companyAccountFromHeader, rihlaahAccountFrom } from '@/lib/email/account-sender';

// Card #819 (W-L5): account mails leave from the one Rihlaah sender address of the environment. Only
// the display name tells Rihlaah's own mails (to platform logins) from a company's.

beforeEach(() => vi.stubEnv('MAIL_SENDER_DOMAIN', undefined));
afterEach(() => vi.unstubAllEnvs());

describe('the sender of an account mail', () => {
  it('is named Rihlaah for Rihlaah itself', () => {
    expect(rihlaahAccountFrom()).toBe('Rihlaah <notifications@mail.rihlaah.com>');
  });

  it('follows the sender domain of the environment', () => {
    vi.stubEnv('MAIL_SENDER_DOMAIN', 'mail-test.rihlaah.com');

    expect(rihlaahAccountFrom()).toBe('Rihlaah <notifications@mail-test.rihlaah.com>');
    expect(companyAccountFromHeader('Al Noor Reizen')).toBe(
      'Al Noor Reizen <notifications@mail-test.rihlaah.com>',
    );
  });

  it.each([
    ['Al Noor Reizen', 'Al Noor Reizen <notifications@mail.rihlaah.com>'],
    ['Noor, Hajj & Umrah B.V.', '"Noor, Hajj & Umrah B.V." <notifications@mail.rihlaah.com>'],
    ['Evil <ceo@bank.nl>', '"Evil ceo@bank.nl" <notifications@mail.rihlaah.com>'],
    ['Al Noor\r\nBcc: x@y.nl', '"Al Noor Bcc: x@y.nl" <notifications@mail.rihlaah.com>'],
    ['Al "Noor" \\', 'Al Noor <notifications@mail.rihlaah.com>'],
    ['النور للسفر', 'النور للسفر <notifications@mail.rihlaah.com>'],
  ])('names the company %j in a header it cannot break', (name, header) => {
    expect(companyAccountFromHeader(name)).toBe(header);
  });
});
