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

  it('carries the tab before the page, and leaves the default one out', () => {
    expect(buildHajjListHref({ season: 's', view: 'no_package', page: 2 })).toBe(
      '/dashboard/organisator/hadj?seizoen=s&status=no_package&pagina=2',
    );
    expect(buildHajjListHref({ view: 'active' })).toBe('/dashboard/organisator/hadj');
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
      view: 'active',
    });
  });

  it('defaults to no season, no search and page 1, also for a broken page', () => {
    expect(parseHajjListParams(new URLSearchParams())).toEqual({
      season: null,
      search: '',
      page: 1,
      view: 'active',
    });
    expect(parseHajjListParams(new URLSearchParams('pagina=abc')).page).toBe(1);
    expect(parseHajjListParams(new URLSearchParams('status=cancelled')).view).toBe('cancelled');
    expect(parseHajjListParams(new URLSearchParams('status=paid')).view).toBe('active');
    expect(parseHajjListParams(new URLSearchParams('pagina=0')).page).toBe(1);
  });
});

describe('HAJJ_ANALYTICS_PATH', () => {
  it('is the analytics page under the Hajj section', () => {
    expect(HAJJ_ANALYTICS_PATH).toBe('/dashboard/organisator/hadj/analytics');
  });
});
