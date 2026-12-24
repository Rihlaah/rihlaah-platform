import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import BookingAnalyticsPage from '@/app/dashboard/organisator/boekingen/analytics/page';

// Card #703: the booking analytics page in nl, en and ar: funnel, heatmap
// weekdays and the time insight follow the language; icons keep following the
// funnel step, not its (translated) label.

const ANALYTICS = {
  funnel: [
    { event_type: 'view_page', unique_sessions: 100 },
    { event_type: 'interaction_persons', unique_sessions: 40 },
  ],
  devices: [{ device_type: 'mobile', unique_sessions: 10 }],
  roomInterest: [],
  timeToConvert: [{ avg_seconds: 300, total_conversions: 5 }],
};

const BOOKINGS = vi.hoisted(() => [] as Array<Record<string, unknown>>);

vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'o1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/useStats', () => ({
  useBookingAnalytics: () => ({ data: ANALYTICS, isPending: false, error: null }),
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: vi.fn() }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/lib/repositories/booking-analytics-repository', () => ({
  fetchAnalyticsTrips: async () => [{ id: 't1', trip_name: 'Umrah mei', start_date: '2099-05-01' }],
  fetchAnalyticsBookings: async () => BOOKINGS,
  fetchAnalyticsRoomTypes: async () => [],
}));
vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({ eq: () => ({ single: async () => ({ data: null }) }) }),
    }),
  },
}));

describe('booking analytics page', () => {
  it.each([
    ['nl', 'Boekinganalyse', 'Pagina bekeken', 'Maandag', 'Snelle beslissers', '40 sessies'],
    ['en', 'Booking analytics', 'Page viewed', 'Monday', 'Quick deciders', '40 sessions'],
    ['ar', 'تحليلات الحجوزات', 'تمت مشاهدة الصفحة', 'الاثنين', 'متخذو القرار السريع', '40 جلسة'],
  ] as const)('shows the %s page', async (locale, title, step, day, insight, sessions) => {
    render(<BookingAnalyticsPage />, { wrapper: await intlWrapper(locale) });

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.getAllByText(step).length).toBeGreaterThan(0);
    expect(screen.getByText(insight)).toBeInTheDocument();
    expect(screen.getAllByText(sessions).length).toBeGreaterThan(0);
    expect(document.querySelector(`[title^="${day} 00:00"]`)).not.toBeNull();
  });

  it('shows a long extra name in full on its bar', async () => {
    const name = 'Upgrade The Address Jabal Omar Makkah Hotel';
    BOOKINGS.push({
      trip_id: 't1',
      created_at: new Date().toISOString(),
      extras_selection: [{ name }],
      room_selection: [],
    });

    render(<BookingAnalyticsPage />, { wrapper: await intlWrapper('nl') });

    // The bar draws its label twice: on the empty part and on the filled part.
    const labels = await screen.findAllByText(name);
    expect(labels).toHaveLength(2);
    for (const label of labels) {
      expect(label).toHaveClass('break-words');
      expect(label).not.toHaveClass('truncate');
    }
  });
});
