import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import FeedbackPage from '@/app/dashboard/organisator/feedback/page';

// Card #703: the feedback overview in nl, en and ar. Data hooks are stubbed.

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org1' } }),
}));
vi.mock('@/hooks/queries/useAlerts', () => ({
  useFeedback: () => ({ data: { answers: [], pilgrimsMap: {} }, isPending: false }),
}));
vi.mock('@/hooks/queries/useTrips', () => ({ useTripList: () => ({ data: [] }) }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));

describe('FeedbackPage', () => {
  it.each([
    ['nl', 'Samenvatting', 'Alle reizen', 'Nog geen feedback beschikbaar.'],
    ['en', 'Summary', 'All trips', 'No feedback available yet.'],
    ['ar', 'الملخص', 'كل الرحلات', 'لا توجد ملاحظات متاحة بعد.'],
  ] as const)('shows the %s texts', async (locale, summary, allTrips, empty) => {
    const Intl = await intlWrapper(locale);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <FeedbackPage />
      </QueryClientProvider>,
      { wrapper: Intl },
    );
    expect(screen.getByText(summary)).toBeInTheDocument();
    expect(screen.getByText(allTrips)).toBeInTheDocument();
    expect(screen.getByText(empty)).toBeInTheDocument();
  });
});
