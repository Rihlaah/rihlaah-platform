import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

// UC-PLAT-575: booking settings at 390 px — wide tables are focusable regions
// and the edit-mode cancel button meets AA contrast.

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

const wrapper = await intlWrapper('nl');

const TABLE_REGIONS = ['Personen', 'Standaard kamerteksten', "Extra's", 'Veelgestelde vragen'];

describe('booking settings accessibility', () => {
  it.each(TABLE_REGIONS)('makes the "%s" table a focusable, named scroll region', (name) => {
    render(<BoekingenInstellingenPage />, { wrapper });

    const region = screen.getByRole('region', { name });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(region).toHaveClass('overflow-x-auto');
  });

  it('leaves no unlabelled horizontal scroll container', () => {
    const { container } = render(<BoekingenInstellingenPage />, { wrapper });

    for (const scroller of container.querySelectorAll('.overflow-x-auto')) {
      expect(scroller).toHaveAttribute('role', 'region');
      expect(scroller).toHaveAttribute('aria-label');
    }
  });

  it('uses the AA yellow for the cancel button in the Branding edit view', () => {
    render(<BoekingenInstellingenPage />, { wrapper });
    const branding = screen.getByRole('heading', { name: 'Branding' }).closest('.shadow');
    fireEvent.click(within(branding as HTMLElement).getByRole('button', { name: 'Bewerken' }));

    const cancel = screen.getByRole('button', { name: 'Annuleer' });
    expect(cancel).toHaveClass('text-yellow-700');
    expect(cancel).not.toHaveClass('text-yellow-400');
  });
});
