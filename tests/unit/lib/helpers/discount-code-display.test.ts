import { afterEach, describe, expect, it } from 'vitest';

import {
  buildDiscountStatusBadge,
  formatDiscountCodeDate,
} from '@/lib/helpers/discount-code-display';

import type { DiscountCodeWithTrips } from '@/lib/types';

const NOW = new Date('2026-10-20T12:00:00');

function codeWith(overrides: Partial<DiscountCodeWithTrips>): DiscountCodeWithTrips {
  return {
    is_active: true,
    starts_at: null,
    expires_at: null,
    max_uses: null,
    used_count: 0,
    ...overrides,
  } as DiscountCodeWithTrips;
}

describe('buildDiscountStatusBadge', () => {
  it('labels an expired code "Verlopen"', () => {
    const badge = buildDiscountStatusBadge(codeWith({ expires_at: '2026-10-19' }), NOW);
    expect(badge.label).toBe('Verlopen');
  });

  it('labels a running code "Actief"', () => {
    expect(buildDiscountStatusBadge(codeWith({}), NOW).label).toBe('Actief');
  });

  it('labels a code that starts later "Ingepland"', () => {
    expect(buildDiscountStatusBadge(codeWith({ starts_at: '2026-10-25' }), NOW).label).toBe(
      'Ingepland',
    );
  });

  it('labels a used-up code "Limiet bereikt"', () => {
    expect(buildDiscountStatusBadge(codeWith({ max_uses: 1, used_count: 1 }), NOW).label).toBe(
      'Limiet bereikt',
    );
  });

  it('labels a deactivated code "Gedeactiveerd"', () => {
    expect(buildDiscountStatusBadge(codeWith({ is_active: false }), NOW).label).toBe(
      'Gedeactiveerd',
    );
  });
});

describe('formatDiscountCodeDate', () => {
  it('formats dd-mm-yyyy with a four-digit year', () => {
    expect(formatDiscountCodeDate('2026-10-19')).toBe('19-10-2026');
  });

  it('shows a dash for an empty date', () => {
    expect(formatDiscountCodeDate(null)).toBe('-');
  });
});

// Card #681, bug 10: the badge follows the Dutch days of the code, like
// fn_apply_discount_code, whatever zone the browser is in. The date picker is
// stored as UTC midnight of the picked day.
describe('buildDiscountStatusBadge in other browser zones (card #681, bug 10)', () => {
  const originalTimeZone = process.env.TZ;

  afterEach(() => {
    if (originalTimeZone === undefined) {
      delete process.env.TZ;
      return;
    }
    process.env.TZ = originalTimeZone;
  });

  it('keeps a code active on its last day for a browser west of Amsterdam', () => {
    process.env.TZ = 'America/Los_Angeles';
    const lastDay = codeWith({ expires_at: '2026-10-20T00:00:00+00:00' });
    // 20 Oct 16:00 in Amsterdam, 07:00 in Los Angeles.
    const badge = buildDiscountStatusBadge(lastDay, new Date('2026-10-20T14:00:00Z'));

    expect(badge.label).toBe('Actief');
  });

  it('keeps a code active until Amsterdam midnight for a browser east of Amsterdam', () => {
    process.env.TZ = 'Asia/Riyadh';
    const lastDay = codeWith({ expires_at: '2026-10-20T00:00:00+00:00' });
    // 20 Oct 23:30 in Amsterdam, already 21 Oct 00:30 in Riyadh.
    const badge = buildDiscountStatusBadge(lastDay, new Date('2026-10-20T21:30:00Z'));

    expect(badge.label).toBe('Actief');
  });

  it('expires a code from the first Amsterdam minute after its last day', () => {
    process.env.TZ = 'America/Los_Angeles';
    const lastDay = codeWith({ expires_at: '2026-10-20T00:00:00+00:00' });
    // 21 Oct 00:30 in Amsterdam, still 20 Oct 15:30 in Los Angeles.
    const badge = buildDiscountStatusBadge(lastDay, new Date('2026-10-20T22:30:00Z'));

    expect(badge.label).toBe('Verlopen');
  });

  it('labels a code that starts tomorrow in Amsterdam "Ingepland" for a browser west of it', () => {
    process.env.TZ = 'America/Los_Angeles';
    const startsTomorrow = codeWith({ starts_at: '2026-10-21T00:00:00+00:00' });
    // 20 Oct 18:00 in Amsterdam, 09:00 in Los Angeles.
    const badge = buildDiscountStatusBadge(startsTomorrow, new Date('2026-10-20T16:00:00Z'));

    expect(badge.label).toBe('Ingepland');
  });
});
