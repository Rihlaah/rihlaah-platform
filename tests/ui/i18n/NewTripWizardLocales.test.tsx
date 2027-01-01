import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import NieuweReisPage from '@/app/dashboard/organisator/reizen/nieuw/page';

// Card #703: the new-trip wizard in Dutch, English and Arabic.

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/database', () => ({
  guideService: { getByOrganizationId: vi.fn(() => Promise.resolve([])) },
  tripService: {},
}));
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/useSessionGuard', () => ({
  useSessionGuard: () => ({ guard: vi.fn(), sessionExpired: false }),
}));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/useSettings', () => ({ useFirstNightCutoff: () => '12:00' }));
vi.mock('@/hooks/queries/useTrips', () => ({
  useCreateTrip: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock('@/hooks/queries/useReferenceData', () => ({
  useActiveCities: () => ({ data: [], isPending: false }),
  useActiveAccommodations: () => ({ data: [], isPending: false }),
  useActiveAirlines: () => ({ data: [], isPending: false }),
  useActiveAirports: () => ({ data: [], isPending: false }),
}));

describe('new trip wizard', () => {
  it('keeps the Dutch copy of step 1', async () => {
    render(<NieuweReisPage />, { wrapper: await intlWrapper('nl') });
    expect(
      await screen.findByRole('heading', { name: 'Nieuwe reis aanmaken' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Stap 1 van 5 - Reisgegevens')).toBeInTheDocument();
  });

  it('speaks English and words the incomplete-step error', async () => {
    render(<NieuweReisPage />, { wrapper: await intlWrapper('en') });
    expect(await screen.findByRole('heading', { name: 'Create new trip' })).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 5 - Trip details')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() =>
      expect(
        screen.getByText('Fill in all fields in step 1 (Trip details) before you continue.'),
      ).toBeInTheDocument(),
    );
  });

  it('speaks Arabic', async () => {
    render(<NieuweReisPage />, { wrapper: await intlWrapper('ar') });
    expect(await screen.findByRole('heading', { name: 'إنشاء رحلة جديدة' })).toBeInTheDocument();
    expect(screen.getByText('الخطوة 1 من 5 - بيانات الرحلة')).toBeInTheDocument();
    expect(screen.getByText('اسم الرحلة')).toBeInTheDocument();
  });

  it.each([
    ['nl', /Hoofdbegeleider/, /^Deze begeleider leidt de reis/],
    ['en', /Lead guide/, /^This guide leads the trip/],
    ['ar', /المرشد الرئيسي/, /^هذا المرشد يقود الرحلة/],
  ] as const)('names the head begeleider field in %s', async (locale, label, help) => {
    render(<NieuweReisPage />, { wrapper: await intlWrapper(locale) });
    expect(await screen.findByLabelText(label)).toHaveAccessibleDescription(help);
  });
});
