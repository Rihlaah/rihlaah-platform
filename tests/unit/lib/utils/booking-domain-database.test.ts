import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  bookingBaseUrlFor,
  bookingServerActionOrigins,
  customBookingDomainHostFor,
  customBookingDomainOrg,
  isBookingHost,
  setDatabaseBookingDomains,
} from '@/lib/utils/booking-domain-utils';

// Card #807: booking domains kept in the database, merged with BOOKING_CUSTOM_DOMAINS.

afterEach(() => {
  setDatabaseBookingDomains(new Map());
  vi.unstubAllEnvs();
});

describe('database booking domains', () => {
  it('serves a host that only the database knows', () => {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', '');
    setDatabaseBookingDomains(new Map([['boeken.acme.nl', 'acme']]));

    expect(isBookingHost('boeken.acme.nl')).toBe(true);
    expect(customBookingDomainOrg('Boeken.Acme.nl:443')).toBe('acme');
    expect(bookingBaseUrlFor('boeken.acme.nl')).toBe('https://boeken.acme.nl');
    expect(customBookingDomainHostFor('acme')).toBe('boeken.acme.nl');
  });

  it('keeps the environment entries next to them', () => {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'product.env.nl=env-org');
    setDatabaseBookingDomains(new Map([['boeken.acme.nl', 'acme']]));

    expect(customBookingDomainOrg('product.env.nl')).toBe('env-org');
    expect(customBookingDomainOrg('boeken.acme.nl')).toBe('acme');
    expect(bookingServerActionOrigins()).toContain('product.env.nl');
  });

  it('lets the database win for the same host', () => {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'boeken.acme.nl=old-org');
    setDatabaseBookingDomains(new Map([['boeken.acme.nl', 'acme']]));

    expect(customBookingDomainOrg('boeken.acme.nl')).toBe('acme');
    expect(customBookingDomainHostFor('old-org')).toBeNull();
  });

  it('gives the database host of an organization before an environment host', () => {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'old.acme.nl=acme');
    setDatabaseBookingDomains(new Map([['new.acme.nl', 'acme']]));

    expect(customBookingDomainHostFor('acme')).toBe('new.acme.nl');
    expect(customBookingDomainOrg('old.acme.nl')).toBe('acme');
  });

  it('leaves an unknown host unknown', () => {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', 'product.env.nl=env-org');
    setDatabaseBookingDomains(new Map([['boeken.acme.nl', 'acme']]));

    expect(isBookingHost('boeken.evil.nl')).toBe(false);
    expect(bookingBaseUrlFor('boeken.evil.nl')).toBeNull();
  });
});
