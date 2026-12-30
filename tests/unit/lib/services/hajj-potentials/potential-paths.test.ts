import { describe, expect, it } from 'vitest';

import {
  buildHajjPotentialsHref,
  parseHajjPotentialsParams,
} from '@/lib/utils/hajj-dashboard-paths';
import { isHajjTabActive } from '@/components/hajj/seasons/HajjSectionNav';

// Card #860: the URL state of the list and the tab of the section.

const LIST = '/dashboard/organisator/hadj';

describe('potentials URL state', () => {
  it('survives a round trip and leaves the defaults out', () => {
    const state = { season: 'hadj-2027', search: 'an', tab: 'handled', page: 2 } as const;
    const href = buildHajjPotentialsHref(state);

    expect(parseHajjPotentialsParams(new URLSearchParams(href.split('?')[1]))).toEqual(state);
    expect(buildHajjPotentialsHref({ tab: 'all', page: 1 })).toBe(`${LIST}/potentials`);
  });

  it('makes only its own tab active', () => {
    expect(isHajjTabActive(`${LIST}/potentials`, `${LIST}/potentials/x`)).toBe(true);
    expect(isHajjTabActive(LIST, `${LIST}/potentials`)).toBe(false);
  });
});
