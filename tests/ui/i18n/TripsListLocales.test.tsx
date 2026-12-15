import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import TripSettingsModal from '@/components/modals/TripSettingsModal';

import { intlWrapper } from '../../stubs/intl-wrapper';

import ReizenPage from '@/app/dashboard/organisator/reizen/page';

// Card #703: the trips list and its default settings in English and Arabic.
// The Dutch copy is covered by the tests of each component.

const TRIP = {
  id: 'trip-1',
  trip_name: 'Umrah mei',
  start_date: '2099-05-01',
  end_date: '2099-05-10',
  groups_count: 2,
  pilgrim_count: 30,
  guides_info: null,
  status: 'planned',
};

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/database', () => ({ tripService: {} }));
vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1' }, isPending: false }),
}));
vi.mock('@/hooks/queries/useTrips', () => ({
  useTripSummaries: () => ({ data: [TRIP], isPending: false, error: null }),
}));
vi.mock('@/hooks/queries/useSettings', () => ({
  useTripSettings: () => ({ data: undefined, isLoading: true, error: null }),
  useUpdateTripSettings: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

describe('trips list', () => {
  it('speaks English', async () => {
    render(<ReizenPage />, { wrapper: await intlWrapper('en') });

    expect(screen.getByRole('heading', { name: 'Trips' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create new trip' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Start date' })).toBeInTheDocument();
    expect(screen.getByText('Planned')).toBeInTheDocument();
    expect(screen.getByText('Not assigned yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Default settings for trips' })).toBeInTheDocument();
  });

  it('speaks Arabic', async () => {
    render(<ReizenPage />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByRole('heading', { name: 'الرحلات' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'إنشاء رحلة جديدة' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'تاريخ البدء' })).toBeInTheDocument();
    expect(screen.getByText('مخطط لها')).toBeInTheDocument();
    expect(screen.getByText('لم يتم التعيين بعد')).toBeInTheDocument();
  });
});

describe('trip settings modal', () => {
  it('shows the loading text in Arabic', async () => {
    render(<TripSettingsModal isOpen onClose={vi.fn()} organizationId="org-1" />, {
      wrapper: await intlWrapper('ar'),
    });

    expect(screen.getByText('الإعدادات الافتراضية للرحلات')).toBeInTheDocument();
  });
});
