import { describe, expect, it } from 'vitest';

import { listProgressOf } from '@/lib/services/hajj-dashboard/list-progress';

import { listRow } from '../../../../stubs/hajj-list-row';

// Card #764: how many of the four steps are done, and the line that says what is next.

const ASKED_AT = '2026-12-02T09:00:00Z';
const HALFWAY = 2;
const READY = 3;
const ALL = 4;

describe('listProgressOf', () => {
  it.each([
    ['a new registration', {}, 1, 'idle', 'packageNotAsked'],
    ['an asked one', { packageCheckRequestedAt: ASKED_AT }, 1, 'waiting', 'packageAsked'],
    ['one without a package', { status: 'no_package' }, 1, 'closed', 'noPackage'],
    ['a cancelled one', { status: 'cancelled' }, 1, 'closed', 'cancelled'],
    ['a converted one', { status: 'converted' }, ALL, 'ready', 'converted'],
  ] as const)('shows %s', (_label, overrides, done, tone, line) => {
    expect(listProgressOf(listRow(overrides))).toEqual({ done, tone, line });
  });

  it.each([
    ['not_requested', HALFWAY, 'idle', 'detailsNotAsked'],
    ['requested', HALFWAY, 'waiting', 'detailsAsked'],
    ['submitted', HALFWAY, 'waiting', 'detailsSubmitted'],
    ['complete', READY, 'ready', 'complete'],
  ] as const)('shows details that are %s', (detailsState, done, tone, line) => {
    const row = listRow({ status: 'package_bought', detailsState });

    expect(listProgressOf(row)).toEqual({ done, tone, line });
  });

  it('is not ready while the package has no trip', () => {
    const missing = [{ code: 'PACKAGE_TRIP_MISSING', field: null }];
    const row = listRow({ status: 'package_bought', detailsState: 'complete', missing });

    expect(listProgressOf(row)).toMatchObject({ tone: 'waiting', line: 'completeWithoutTrip' });
  });
});
