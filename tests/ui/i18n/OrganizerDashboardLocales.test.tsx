import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import DashboardPage from '@/app/dashboard/organisator/page';

// Card #703: the organizer dashboard in nl, en and ar. Data hooks are stubbed.

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      getUser: async () => ({ data: { user: { id: 'u1' } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  },
}));
vi.mock('@/lib/auth-utils', () => ({ checkUserRole: async () => ({ id: 'u1' }) }));
vi.mock('@/lib/database', () => ({ userService: { getById: vi.fn() } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('@/hooks/queries/useAlerts', () => ({
  useDashboardAlerts: () => ({ data: { count: 3, alerts: [] }, isPending: false }),
}));
vi.mock('@/hooks/queries/useStats', () => ({
  useWeather: () => ({ data: undefined }),
  useDashboardTrips: () => ({ data: [] }),
}));
vi.mock('@/components/layout/Logo', () => ({ default: () => null }));
vi.mock('@/components/ui/TripCard', () => ({ default: () => null }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/components/organizer/PaymentOnboardingBanner', () => ({ default: () => null }));

describe('organizer dashboard', () => {
  it.each([
    ['nl', 'Meldingen (3)', 'Actieve reizen', 'Geen komende reizen gevonden', '24 Safar 1447 AH'],
    ['en', 'Alerts (3)', 'Active trips', 'No upcoming trips found', '24 Safar 1447 AH'],
    ['ar', 'التنبيهات (3)', 'الرحلات النشطة', 'لم يتم العثور على رحلات قادمة', '24 صفر 1447 هـ'],
  ] as const)('shows the %s texts', async (locale, alerts, active, upcomingEmpty, hijri) => {
    const Intl = await intlWrapper(locale);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <DashboardPage />
      </QueryClientProvider>,
      { wrapper: Intl },
    );
    expect(await screen.findByText(alerts)).toBeInTheDocument();
    expect(screen.getByText(active)).toBeInTheDocument();
    expect(screen.getByText(upcomingEmpty)).toBeInTheDocument();
    expect(screen.getByText(hijri)).toBeInTheDocument();
  });
});
