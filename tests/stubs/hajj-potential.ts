import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';

import type {
  HajjPotentialDetail,
  HajjPotentialListResult,
  HajjPotentialListRow,
} from '@/lib/services/hajj-potentials/potential-types';

// Card #860: a potential as the list and the detail page receive it.

export function potentialRow(overrides: Partial<HajjPotentialListRow> = {}): HajjPotentialListRow {
  return {
    id: 'pot-1',
    status: 'new',
    name: 'anass',
    email: 'anass@example.com',
    phone: '',
    filled: 2,
    needed: 6,
    hasPhoto: true,
    hasPassportCopy: false,
    commentCount: 1,
    createdAt: '2026-12-01T10:00:00Z',
    lastActivityAt: '2026-12-02T10:00:00Z',
    ...overrides,
  };
}

export function potentialList(
  overrides: Partial<HajjPotentialListResult> = {},
): HajjPotentialListResult {
  const season = { id: 's1', slug: 'hadj-2027', name: 'Hadj mei 2027', registrationCount: 0 };
  return {
    seasons: [season],
    season,
    rows: [potentialRow()],
    total: 1,
    counts: { all: 1, new: 1, incomplete: 0, handled: 0 },
    page: 1,
    pageSize: 50,
    ...overrides,
  };
}

export function potentialDetail(overrides: Partial<HajjPotentialDetail> = {}): HajjPotentialDetail {
  return {
    id: 'pot-1',
    status: 'new',
    season: {
      id: 's1',
      slug: 'hadj-2027',
      name: 'Hadj mei 2027',
      maxPersons: 4,
      features: NO_HAJJ_FEATURES,
      customQuestions: [],
    },
    typed: { first_name: 'anass', email: 'anass@example.com' },
    corrections: {},
    hasPhoto: true,
    hasPassportCopy: false,
    createdAt: '2026-12-01T10:00:00Z',
    lastActivityAt: '2026-12-02T10:00:00Z',
    customerUpdatedAt: null,
    comments: [{ id: 'c1', authorName: 'Sara', body: 'Gebeld', createdAt: '2026-12-02T09:00:00Z' }],
    ...overrides,
  };
}
