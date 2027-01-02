import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import NieuweReisPage from '@/app/dashboard/organisator/reizen/nieuw/page';

// Card #703: the new-trip wizard in Dutch, English and Arabic.

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/database', () => ({
  newTripService: { getCopyableTrips: vi.fn(() => Promise.resolve([])) },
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
  useCurrentUser: () => ({ data: { id: 'user-1', organization_id: 'org-1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/useSettings', async () => {
  const { DEFAULT_TRIP_SCHEDULE_SETTINGS: schedule } =
    await import('@/lib/utils/trip-schedule-settings');
  return { useNewTripSettings: () => ({ schedule, roomCountMode: 'from_bookings' }) };
});
vi.mock('@/hooks/queries/useTrips', () => ({
  useCreateTrip: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock('@/hooks/queries/useReferenceData', () => ({
  useActiveCities: () => ({ data: [], isPending: false }),
  useActiveAccommodations: () => ({ data: [], isPending: false }),
  useActiveAirlines: () => ({ data: [], isPending: false }),
  useActiveAirports: () => ({ data: [], isPending: false }),
}));

beforeEach(() => window.localStorage.clear());

async function renderPage(locale: 'nl' | 'en' | 'ar') {
  const wrapper = await intlWrapper(locale);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <NieuweReisPage />
    </QueryClientProvider>,
    { wrapper },
  );
  return userEvent.setup();
}

const button = (name: string) => screen.getByRole('button', { name });
const steps = () => screen.getAllByRole('listitem').map((step) => step.getAttribute('aria-label'));

describe('new trip wizard', () => {
  it('keeps the Dutch copy of the design', async () => {
    const user = await renderPage('nl');
    expect(
      await screen.findByRole('heading', { name: 'Nieuwe reis aanmaken' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Eerdere reis kopiëren' })).toBeInTheDocument();

    await user.click(button('Leeg beginnen'));

    expect(steps()).toEqual(['Vluchten', 'Verblijf', 'Kamertypes', 'Reisschema']);
    expect(screen.getByText('Concept automatisch opgeslagen')).toBeInTheDocument();
  });

  it('speaks English and words the incomplete-step error', async () => {
    const user = await renderPage('en');
    expect(await screen.findByRole('heading', { name: 'Create new trip' })).toBeInTheDocument();

    await user.click(button('Start empty'));
    await user.click(button('Continue to stay'));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Fill in the number, date, airports, times and airline of every flight.',
    );
    expect(steps()).toEqual(['Flights', 'Stay', 'Room types', 'Schedule']);
  });

  it('speaks Arabic', async () => {
    const user = await renderPage('ar');
    expect(await screen.findByRole('heading', { name: 'إنشاء رحلة جديدة' })).toBeInTheDocument();

    await user.click(button('البدء من الصفر'));

    expect(steps()).toEqual(['رحلات الطيران', 'الإقامة', 'أنواع الغرف', 'جدول الرحلة']);
    expect(screen.getByLabelText('اسم الرحلة')).toBeInTheDocument();
  });

  it.each([
    ['nl', 'Leeg beginnen', /Hoofdbegeleider/, /^Deze begeleider leidt de reis/],
    ['en', 'Start empty', /Lead guide/, /^This guide leads the trip/],
    ['ar', 'البدء من الصفر', /المرشد الرئيسي/, /^هذا المرشد يقود الرحلة/],
  ] as const)('names the head begeleider field in %s', async (locale, start, label, help) => {
    const user = await renderPage(locale);

    await user.click(await screen.findByRole('button', { name: start }));

    expect(screen.getByLabelText(label)).toHaveAccessibleDescription(help);
  });
});
