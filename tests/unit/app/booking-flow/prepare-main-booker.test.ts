import { describe, expect, it } from 'vitest';

import { prepareMainBooker } from '@/app/(public)/book/[orgSlug]/[tripSlug]/useBookingFlow';

const booker = {
  aanhef: 'heer',
  first_name: 'Mollie',
  last_name: 'Test',
  address: 'Teststraat 1',
  postal_code: '1011aa',
  city: 'Amsterdam',
  land: 'Nederland',
  date_of_birth: '1985-05-15',
  phone: '0612345678',
  emailadres: 'test@example.com',
};

describe('prepareMainBooker', () => {
  it('normalizes the postal code so the first and a retried submit build the same payload', () => {
    const first = prepareMainBooker(booker);
    const retried = prepareMainBooker({ ...booker, postal_code: '1011 AA' });

    expect(first.postal_code).toBe('1011 AA');
    expect(first).toEqual(retried);
  });

  it('derives the gender from the salutation', () => {
    expect(prepareMainBooker(booker).gender).toBe('male');
  });
});
