import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';

import GroupDetailPage from '@/app/dashboard/organisator/reizen/[id]/groepen/[groupId]/page';

// Card #703: the group detail page in Dutch, English and Arabic. Group, guide
// and pilgrim names are data.

const GROUP = {
  id: 'grp-1',
  group_name: 'Groep A',
  guides: [],
  pilgrims: [{ id: 'p-1', first_name: 'Amina', last_name: 'Bakker', email: 'amina@example.com' }],
};

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useParams: () => ({ id: 'trip-1', groupId: 'grp-1' }),
}));
vi.mock('@/lib/database', () => ({
  guideService: { getByOrganizationId: () => Promise.resolve([]) },
}));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({
    data: { organization_id: 'org-1', role: 'organizer' },
    isPending: false,
  }),
}));
const idleMutation = { mutateAsync: vi.fn(), isPending: false };
vi.mock('@/hooks/queries/useGroups', () => ({
  useGroupsByTrip: () => ({ data: [GROUP], isPending: false, error: null }),
  useUpdateGroup: () => idleMutation,
  useDeleteGroup: () => idleMutation,
  useAssignPilgrimToGroup: () => idleMutation,
  useRemovePilgrimFromGroup: () => idleMutation,
  useMovePilgrimToGroup: () => idleMutation,
}));
vi.mock('@/hooks/queries/useTrips', () => ({
  useTrip: () => ({ data: { status: 'planned', max_group_size: 15 } }),
  useTripDetails: () => ({ data: { pilgrims: [] } }),
}));

describe('group detail page', () => {
  it('keeps the Dutch copy', async () => {
    render(<GroupDetailPage />, { wrapper: await intlWrapper('nl') });
    expect(screen.getByText('Groepsnaam')).toBeInTheDocument();
    expect(screen.getByText('Geen begeleider toegewezen')).toBeInTheDocument();
    expect(screen.getByText('Pelgrims (1)')).toBeInTheDocument();
  });

  it('speaks English', async () => {
    render(<GroupDetailPage />, { wrapper: await intlWrapper('en') });
    expect(screen.getByText('Group name')).toBeInTheDocument();
    expect(screen.getByText('No guide assigned')).toBeInTheDocument();
    expect(screen.getByText('Pilgrims (1)')).toBeInTheDocument();
    expect(screen.getByText('Amina')).toBeInTheDocument();
  });

  it('speaks Arabic', async () => {
    render(<GroupDetailPage />, { wrapper: await intlWrapper('ar') });
    expect(screen.getByText('اسم المجموعة')).toBeInTheDocument();
    expect(screen.getByText('لم يتم تعيين مرشد')).toBeInTheDocument();
    expect(screen.getByText('المسافرون (1)')).toBeInTheDocument();
  });
});
