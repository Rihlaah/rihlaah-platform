import { describe, expect, it } from 'vitest';

import {
  matchesSelectedCategories,
  normalizeCategory,
  VALID_CATEGORIES,
} from '@/lib/utils/alert-category-filter';

import type { AlertCategory } from '@/lib/utils/alert-category-filter';

describe('TC-NOTIF-05: meldingen category URL-parameter filtering', () => {
  it('recognizes ?category=Financieel as a valid filter value', () => {
    expect(VALID_CATEGORIES.includes('Financieel' as AlertCategory)).toBe(true);
  });

  it('rejects an unknown category param', () => {
    expect(VALID_CATEGORIES.includes('NietBestaand' as AlertCategory)).toBe(false);
  });

  it('matches only alerts in the selected category when a filter is active', () => {
    const financialAlert = { category: 'Financieel' as AlertCategory };
    const operationalAlert = { category: 'Operationeel' as AlertCategory };

    expect(matchesSelectedCategories(financialAlert, ['Financieel'])).toBe(true);
    expect(matchesSelectedCategories(operationalAlert, ['Financieel'])).toBe(false);
  });

  it('matches every alert when no category filter is selected (param removed)', () => {
    const financialAlert = { category: 'Financieel' as AlertCategory };
    const operationalAlert = { category: 'Operationeel' as AlertCategory };

    expect(matchesSelectedCategories(financialAlert, [])).toBe(true);
    expect(matchesSelectedCategories(operationalAlert, [])).toBe(true);
  });

  it('normalizes the payment_failed DB value to the PaymentFailed UI category', () => {
    expect(normalizeCategory('payment_failed')).toBe('PaymentFailed');
  });
});
