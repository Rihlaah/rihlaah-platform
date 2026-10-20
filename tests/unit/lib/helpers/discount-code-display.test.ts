import { describe, expect, it } from 'vitest';

import {
  buildDiscountStatusBadge,
  formatDiscountCodeDate,
} from '@/lib/helpers/discount-code-display';

import type { DiscountCodeWithTrips } from '@/lib/types';

const NOW = new Date(2026, 9, 20, 12, 0, 0);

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
