import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import StatistiekenPage from '@/app/dashboard/organisator/boekingen/statistieken/page';

// Card #703: the booking statistics page in nl, en and ar.

const STATS = {
  kpis: {
    total_bookings: 12,
    total_pilgrims: 30,
    total_revenue: 4500,
    cancelled_bookings: 1,
    average_revenue: 375,
    average_pilgrims_per_booking: 2.5,
    average_lead_time: 45,
    payment_status_counts: { paid: 5, deposit_paid: 4, unpaid: 3 },
    overdue_count: 0,
  },
  timeline: [],
  trips: {
    total_active_trips: 2,
    top_trips: [{ name: 'Umrah mei', booking_count: 7, revenue: 3000 }],
  },
  pilgrims: {
    gender_counts: { male: 10, female: 20 },
    average_age: 41.5,
    medical_count: 3,
    mobility_count: 2,
    total_for_demo: 30,
  },
};

vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'o1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/useStats', () => ({
  useOrganizerStatistics: () => ({ data: STATS, isPending: false, error: null }),
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: vi.fn() }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  AreaChart: () => null,
  BarChart: () => null,
  Area: () => null,
  Bar: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));

describe('booking statistics page', () => {
  it.each([
    ['nl', 'Statistieken', 'Boeking voor vertrek', '45 dagen', '7 boekingen', '41.5 jaar'],
    ['en', 'Statistics', 'Booking before departure', '45 days', '7 bookings', '41.5 years'],
    ['ar', 'الإحصاءات', 'الحجز قبل المغادرة', '45 يوما', '7 حجوزات', '41.5 سنة'],
  ] as const)('shows the %s page', async (locale, title, leadTime, days, bookings, age) => {
    render(<StatistiekenPage />, { wrapper: await intlWrapper(locale) });

    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.getByText(leadTime)).toBeInTheDocument();
    expect(screen.getByText(days)).toBeInTheDocument();
    expect(screen.getByText(bookings)).toBeInTheDocument();
    expect(screen.getByText(age)).toBeInTheDocument();
  });
});
