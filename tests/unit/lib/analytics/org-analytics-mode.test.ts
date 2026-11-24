import { describe, expect, it } from 'vitest';

import { resolveMetaPixelId, resolveOrgAnalyticsMode } from '@/lib/analytics/org-analytics-mode';

describe('resolveOrgAnalyticsMode', () => {
  it('resolves GTM mode for a valid container id', () => {
    expect(
      resolveOrgAnalyticsMode({ gaMeasurementId: null, gtmContainerId: 'GTM-ABC123' }),
    ).toEqual({
      mode: 'gtm',
      id: 'GTM-ABC123',
    });
  });

  it('resolves gtag mode for a valid measurement id', () => {
    expect(resolveOrgAnalyticsMode({ gaMeasurementId: 'G-ABC1234', gtmContainerId: null })).toEqual(
      {
        mode: 'gtag',
        id: 'G-ABC1234',
      },
    );
  });

  it('prefers GTM when both ids are valid, so GA4 is not double counted', () => {
    expect(
      resolveOrgAnalyticsMode({ gaMeasurementId: 'G-ABC1234', gtmContainerId: 'GTM-ABC123' }),
    ).toEqual({ mode: 'gtm', id: 'GTM-ABC123' });
  });

  it('falls through to gtag mode when the container id is malformed', () => {
    expect(
      resolveOrgAnalyticsMode({ gaMeasurementId: 'G-ABC1234', gtmContainerId: 'gtm-abc123' }),
    ).toEqual({ mode: 'gtag', id: 'G-ABC1234' });
  });

  it('returns null when nothing is configured', () => {
    expect(resolveOrgAnalyticsMode({ gaMeasurementId: null, gtmContainerId: null })).toBeNull();
  });

  it.each([
    ['lowercase prefix', 'gtm-abc123'],
    ['too short', 'GTM-ABC'],
    ['too long', 'GTM-ABCDEFGHIJKLM'],
    ['lowercase body', 'GTM-abc123'],
    ['script-injection attempt', 'GTM-ABC"><script>alert(1)</script>'],
    ['quote-breaking attempt', "GTM-ABC123');alert(1);//"],
    ['empty string', ''],
  ])('rejects a malformed container id (%s)', (_label, gtmContainerId) => {
    expect(resolveOrgAnalyticsMode({ gaMeasurementId: null, gtmContainerId })).toBeNull();
  });

  it.each([
    ['lowercase prefix', 'g-abc1234'],
    ['wrong prefix', 'UA-123456-1'],
    ['too short id', 'G-ABC'],
    ['script-injection attempt', "G-ABC123'; alert(1); //"],
    ['empty string', ''],
  ])('rejects a malformed measurement id (%s)', (_label, gaMeasurementId) => {
    expect(resolveOrgAnalyticsMode({ gaMeasurementId, gtmContainerId: null })).toBeNull();
  });
});

describe('resolveMetaPixelId', () => {
  const base = { gaMeasurementId: null, gtmContainerId: null };

  it('returns a valid numeric pixel id', () => {
    expect(resolveMetaPixelId({ ...base, metaPixelId: '599569950607562' })).toBe('599569950607562');
  });

  it.each([undefined, null, '', '123', 'abc1234567890', "1234567890');alert(1)//"])(
    'returns null for %s',
    (metaPixelId) => {
      expect(resolveMetaPixelId({ ...base, metaPixelId })).toBeNull();
    },
  );
});
