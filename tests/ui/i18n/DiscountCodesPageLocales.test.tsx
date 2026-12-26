import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import KortingscodesPage from '@/app/dashboard/organisator/boekingen/kortingscodes/page';

// Card #703: the discount codes overview in nl, en and ar. Money, dates and the
// usage counts follow the language; the codes themselves are data.

const CODE = {
  id: 'c1',
  code: 'ZOMER10',
  discount_type: 'fixed',
  discount_scope: 'per_pax',
  value: 50,
  applies_to_all_trips: true,
  trips: [],
  used_count: 3,
  max_uses: 10,
  total_discount_amount: 275,
  is_active: true,
  starts_at: null,
  expires_at: '2099-05-01',
};

vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'o1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/useDiscountCodes', () => ({
  useDiscountCodes: () => ({ data: [CODE], isPending: false, error: null }),
  useUpsertDiscountCode: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteDiscountCode: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock('@/hooks/queries/useTrips', () => ({
  useTripSummaries: () => ({ data: [], isPending: false, error: null }),
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: vi.fn() }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/components/DiscountCodeModal', () => ({ default: () => null }));

describe('discount codes page', () => {
  it.each([
    ['nl', 'Kortingscodes', '1 kortingscodes', 'Alle reizen', '3 keer gebruikt / 10 max'],
    ['en', 'Discount codes', '1 discount code', 'All trips', 'Used 3 times / 10 max'],
    ['ar', 'أكواد الخصم', 'كود خصم واحد', 'جميع الرحلات', 'استخدم 3 مرات / الحد الأقصى 10'],
  ] as const)('shows the %s overview', async (locale, title, subtitle, allTrips, usage) => {
    render(<KortingscodesPage />, { wrapper: await intlWrapper(locale) });

    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.getByText(subtitle)).toBeInTheDocument();
    expect(screen.getByText(allTrips)).toBeInTheDocument();
    expect(screen.getByText(usage)).toBeInTheDocument();
    expect(screen.getByText('ZOMER10')).toBeInTheDocument();
  });

  it('writes the date with Latin digits and keeps Western digits in Arabic', async () => {
    render(<KortingscodesPage />, { wrapper: await intlWrapper('ar') });

    expect(document.body.textContent).not.toMatch(/[٠-٩]/);
    expect(document.body.textContent).toContain('01-05-2099');
  });

  it('shows the stored savings of a fixed code, not uses times the current value (#753)', async () => {
    render(<KortingscodesPage />, { wrapper: await intlWrapper('nl') });

    expect(screen.getByText(/275,00/)).toBeInTheDocument();
    expect(screen.queryByText(/150,00/)).not.toBeInTheDocument();
  });
});
