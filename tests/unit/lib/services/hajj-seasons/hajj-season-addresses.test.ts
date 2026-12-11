import { afterEach, describe, expect, it, vi } from 'vitest';

import { buildSeasonAddresses } from '@/lib/services/hajj-seasons/hajj-season-addresses';

// Card #683: where the public page of a season lives. The Rihlaah address needs the booking host
// that belongs to this deployment; the own address exists only for an organisation that has a
// registered booking domain.

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('buildSeasonAddresses', () => {
  it('gives the Rihlaah address on the booking host of the app host', () => {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', '');

    const addresses = buildSeasonAddresses({
      orgSlug: 'umrah-travel',
      seasonSlug: 'hadj-mei-2027',
      siteUrl: 'https://app.rihlaah.com',
    });

    expect(addresses).toEqual({
      rihlaahPath: '/hadj/umrah-travel/hadj-mei-2027',
      rihlaahUrl: 'https://book.rihlaah.com/hadj/umrah-travel/hadj-mei-2027',
      ownUrl: null,
    });
  });

  it('shows the path only when no booking host can be derived', () => {
    vi.stubEnv('BOOKING_CUSTOM_DOMAINS', '');

    const addresses = buildSeasonAddresses({
      orgSlug: 'umrah-travel',
      seasonSlug: 'hadj-mei-2027',
      siteUrl: 'http://localhost:3000',
    });

    expect(addresses.rihlaahUrl).toBeNull();
    expect(addresses.rihlaahPath).toBe('/hadj/umrah-travel/hadj-mei-2027');
  });

  it('adds the short address on the own domain of the organisation', () => {
    vi.stubEnv(
      'BOOKING_CUSTOM_DOMAINS',
      'product.other.nl=other, product.celebrityhajj.nl=celebrityhajj',
    );

    const addresses = buildSeasonAddresses({
      orgSlug: 'celebrityhajj',
      seasonSlug: 'hadj-mei-2027',
      siteUrl: 'https://app.rihlaah.com',
    });

    expect(addresses.ownUrl).toBe('https://product.celebrityhajj.nl/hadj/hadj-mei-2027');
  });
});
