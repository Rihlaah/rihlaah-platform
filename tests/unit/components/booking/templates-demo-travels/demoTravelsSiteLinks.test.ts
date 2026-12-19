import { describe, expect, it } from 'vitest';

import {
  resolveSiteLinkBase,
  websiteOrigin,
} from '@/components/booking/templates-demo-travels/demoTravelsSiteLinks';

describe('websiteOrigin', () => {
  it('keeps only the origin of the organization website', () => {
    expect(websiteOrigin('https://www.demotravel.nl/umrah')).toBe('https://www.demotravel.nl');
    expect(websiteOrigin('demotravel.nl')).toBe('https://demotravel.nl');
  });

  it('is null without a usable website', () => {
    expect(websiteOrigin(null)).toBeNull();
    expect(websiteOrigin('')).toBeNull();
    expect(websiteOrigin('http://')).toBeNull();
  });
});

describe('resolveSiteLinkBase', () => {
  it('stays root-relative on a proxied path of the organization site', () => {
    expect(resolveSiteLinkBase('/proxy-boeken/umrah-eind-december2', 'https://demotravel.nl')).toBe(
      '',
    );
  });

  it('points to the organization website on the platform booking host', () => {
    expect(resolveSiteLinkBase('/book/demo/trip', 'https://demotravel.nl/x')).toBe(
      'https://demotravel.nl',
    );
    expect(resolveSiteLinkBase('/booking/success', 'https://demotravel.nl')).toBe(
      'https://demotravel.nl',
    );
  });

  it('falls back to root-relative links on the platform host without a website', () => {
    expect(resolveSiteLinkBase('/book/demo/trip', null)).toBe('');
  });
});
