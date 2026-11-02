import { describe, expect, it } from 'vitest';

import { MOLLIE_DASHBOARD_URL, mollieDashboardUrl } from '@/lib/utils/mollie-dashboard-url';

describe('mollieDashboardUrl', () => {
  it('deep-links to the website profile when both ids are known', () => {
    expect(
      mollieDashboardUrl({
        organizationId: 'org_19698988',
        profileId: 'pfl_rZitGkVMpb',
        fallbackUrl: 'https://my.mollie.com/dashboard/onboarding',
      }),
    ).toBe('https://my.mollie.com/dashboard/org_19698988/settings/profiles/pfl_rZitGkVMpb');
  });

  it('percent-encodes the ids', () => {
    expect(
      mollieDashboardUrl({ organizationId: 'org/1', profileId: 'pfl 2', fallbackUrl: null }),
    ).toBe('https://my.mollie.com/dashboard/org%2F1/settings/profiles/pfl%202');
  });

  it.each([
    [null, 'pfl_1'],
    ['org_1', null],
    [undefined, undefined],
    ['', 'pfl_1'],
  ])('falls back to the given url when ids are %s / %s', (organizationId, profileId) => {
    expect(
      mollieDashboardUrl({ organizationId, profileId, fallbackUrl: 'https://x.test/onboarding' }),
    ).toBe('https://x.test/onboarding');
  });

  it('falls back to the general dashboard without ids or fallback url', () => {
    expect(mollieDashboardUrl({ organizationId: null, profileId: null, fallbackUrl: null })).toBe(
      MOLLIE_DASHBOARD_URL,
    );
  });
});
