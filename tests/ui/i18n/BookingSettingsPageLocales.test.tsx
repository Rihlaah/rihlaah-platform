import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the booking settings page in en and ar (nl is covered by
// BookingSettingsA11y). The stored payment-method keys stay Dutch; the label
// shown for them translates.

vi.mock('@/lib/supabase/client', () => ({ supabase: { auth: { getSession: vi.fn() } } }));
vi.mock('next/font/google', () => ({
  Lexend_Deca: () => ({ className: 'lexend-mock', variable: '--font-lexend' }),
}));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/components/ui/RichTextEditor', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: vi.fn() }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/useSettings', () => {
  const mutation = { mutateAsync: vi.fn(), isPending: false };
  return {
    useOrgBookingSettings: () => ({ data: {}, error: null, isPending: false }),
    useUpdateOrgBookingSettings: () => mutation,
    useUploadOrgBrandingImage: () => mutation,
  };
});

const { default: BoekingenInstellingenPage } =
  await import('@/app/dashboard/organisator/boekingen/instellingen/page');

describe('booking settings page', () => {
  it.each([
    ['en', 'Booking settings', 'Payment methods', 'Cash payment', 'No persons configured'],
    ['ar', 'إعدادات الحجز', 'طرق الدفع', 'الدفع نقدا', 'لم يتم إعداد أي أشخاص'],
  ] as const)('shows the %s sections', async (locale, title, payments, cash, empty) => {
    render(<BoekingenInstellingenPage />, { wrapper: await intlWrapper(locale) });

    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: payments })).toBeInTheDocument();
    expect(screen.getByText(cash)).toBeInTheDocument();
    expect(screen.getByText(empty)).toBeInTheDocument();
  });

  it('words the edit controls in English', async () => {
    render(<BoekingenInstellingenPage />, { wrapper: await intlWrapper('en') });
    const branding = screen.getByRole('heading', { name: 'Branding' }).closest('.shadow');
    fireEvent.click(within(branding as HTMLElement).getByRole('button', { name: 'Edit' }));

    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });
});
