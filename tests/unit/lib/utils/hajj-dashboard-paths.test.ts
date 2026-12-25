import { describe, expect, it } from 'vitest';

import {
  buildHajjListHref,
  HAJJ_ANALYTICS_PATH,
  hajjRegistrationDashboardPath,
  parseHajjListParams,
} from '@/lib/utils/hajj-dashboard-paths';

// Card #683: the season, search term and page of the organiser list live in the URL, so a reload
// and the back button keep them.

describe('hajjRegistrationDashboardPath', () => {
  it('is the fixed detail path of a registration', () => {
    expect(hajjRegistrationDashboardPath('abc')).toBe(
      '/dashboard/organisator/hadj/registraties/abc',
    );
  });
});

describe('buildHajjListHref', () => {
  it('is the bare list path without any state', () => {
    expect(buildHajjListHref({})).toBe('/dashboard/organisator/hadj');
  });

  it('carries season, search and page, and leaves page 1 out', () => {
    expect(buildHajjListHref({ season: 'hadj-mei-2027', search: 'aisha', page: 2 })).toBe(
      '/dashboard/organisator/hadj?seizoen=hadj-mei-2027&q=aisha&pagina=2',
    );
    expect(buildHajjListHref({ season: 'hadj-mei-2027', page: 1 })).toBe(
      '/dashboard/organisator/hadj?seizoen=hadj-mei-2027',
    );
  });

  it('carries the status filter before the page', () => {
    expect(buildHajjListHref({ season: 's', status: 'no_package', page: 2 })).toBe(
      '/dashboard/organisator/hadj?seizoen=s&status=no_package&pagina=2',
    );
    expect(buildHajjListHref({ status: null })).toBe('/dashboard/organisator/hadj');
  });

  it('carries the filters on both steps, and reads them back (card #830)', () => {
    const href = buildHajjListHref({ packageReported: false, detailsState: 'submitted' });
    expect(href).toBe('/dashboard/organisator/hadj?pakket=nee&gegevens=submitted');
    expect(parseHajjListParams(new URLSearchParams(href.split('?')[1]))).toMatchObject({
      packageReported: false,
      detailsState: 'submitted',
    });
    expect(parseHajjListParams(new URLSearchParams('pakket=x&gegevens=y'))).toMatchObject({
      packageReported: null,
      detailsState: null,
    });
  });

  it('encodes the search term and drops a blank one', () => {
    expect(buildHajjListHref({ search: 'a b&c' })).toBe('/dashboard/organisator/hadj?q=a+b%26c');
    expect(buildHajjListHref({ search: '   ' })).toBe('/dashboard/organisator/hadj');
  });
});

describe('parseHajjListParams', () => {
  it('reads the three URL parameters', () => {
    const params = new URLSearchParams('seizoen=hadj-mei-2027&q=aisha&pagina=3');

    expect(parseHajjListParams(params)).toEqual({
      season: 'hadj-mei-2027',
      search: 'aisha',
      page: 3,
      status: null,
      packageReported: null,
      detailsState: null,
    });
  });

  it('defaults to no season, no search and page 1, also for a broken page', () => {
    expect(parseHajjListParams(new URLSearchParams())).toEqual({
      season: null,
      search: '',
      page: 1,
      status: null,
      packageReported: null,
      detailsState: null,
    });
    expect(parseHajjListParams(new URLSearchParams('pagina=abc')).page).toBe(1);
    expect(parseHajjListParams(new URLSearchParams('status=cancelled')).status).toBe('cancelled');
    expect(parseHajjListParams(new URLSearchParams('status=paid')).status).toBeNull();
    expect(parseHajjListParams(new URLSearchParams('pagina=0')).page).toBe(1);
  });
});

describe('HAJJ_ANALYTICS_PATH', () => {
  it('is the analytics page under the Hajj section', () => {
    expect(HAJJ_ANALYTICS_PATH).toBe('/dashboard/organisator/hadj/analytics');
  });
});
