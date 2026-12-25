import { describe, expect, it } from 'vitest';

import { companyAccountFromHeader, RIHLAAH_ACCOUNT_FROM } from '@/lib/email/account-sender';

// Card #819 (W-L5): `account@` is the address organizers learn to trust, so only Rihlaah's own
// mails carry it; a company can never get its name in front of it.

describe('the sender of an account mail', () => {
  it('is the account address for Rihlaah itself', () => {
    expect(RIHLAAH_ACCOUNT_FROM).toBe('Rihlaah <account@mail.rihlaah.com>');
  });

  it.each([
    ['Al Noor Reizen', 'Al Noor Reizen <bookings@mail.rihlaah.com>'],
    ['Rihlaah Support', 'Rihlaah Support <bookings@mail.rihlaah.com>'],
    ['Noor, Hajj & Umrah B.V.', '"Noor, Hajj & Umrah B.V." <bookings@mail.rihlaah.com>'],
    ['Evil <ceo@bank.nl>', '"Evil ceo@bank.nl" <bookings@mail.rihlaah.com>'],
    ['Al Noor\r\nBcc: x@y.nl', '"Al Noor Bcc: x@y.nl" <bookings@mail.rihlaah.com>'],
    ['Al "Noor" \\', 'Al Noor <bookings@mail.rihlaah.com>'],
    ['النور للسفر', 'النور للسفر <bookings@mail.rihlaah.com>'],
  ])('is another address for the company %j, in a header it cannot break', (name, header) => {
    expect(companyAccountFromHeader(name)).toBe(header);
  });
});
