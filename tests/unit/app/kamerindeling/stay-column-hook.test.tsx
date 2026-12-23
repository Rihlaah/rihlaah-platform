import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import { useRoomManagement } from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-room-management';

/**
 * Card #803: the page of a stay loads each hotel with the same hook, with its own hotel id.
 */

const mocks = vi.hoisted(() => ({
  run: vi.fn(),
  stays: [
    { pilgrimId: 'adam', bookedAccommodationId: 'voco' },
    { pilgrimId: 'yusuf', bookedAccommodationId: 'addr' },
  ],
  trip: {
    status: 'active',
    accommodations: [
      { id: 'voco', city: 'Mekka', upgrade_of_id: null },
      { id: 'addr', city: 'Mekka', upgrade_of_id: 'voco' },
    ],
    pilgrims: [{ id: 'adam' }, { id: 'yusuf' }],
  },
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: 'trip-1', accommodationId: 'voco' }),
  useRouter: () => ({}),
}));
vi.mock('@/lib/supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ eq: async () => ({ data: [] }) }) }) },
}));
vi.mock('@/hooks/queries/useCurrentUser', () => {
  const data = { id: 'user-1' };
  return { useCurrentUser: () => ({ data }) };
});
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useRooms', () => ({
  useAutomaticRoomAssignment: () => ({ mutateAsync: mocks.run }),
  useConfirmRoomChanges: () => ({}),
  useCopyRoomData: () => ({}),
  useUpsertRoomTypeCounts: () => ({}),
}));
vi.mock('@/lib/database', () => ({
  tripService: { getWithDetails: async () => mocks.trip },
  roomAvailabilityService: { getByAccommodationId: async () => [] },
  roomTypeCountsService: { getByAccommodationId: async () => [] },
  roomCopyService: { getAccommodationsWithRoomData: async () => [] },
  unassignedPilgrimReasonsService: { getByAccommodationId: async () => [] },
}));
vi.mock('@/lib/actions/upgrade-stay', () => ({
  getUpgradeStayAction: async () => ({ stayId: 'voco', stays: mocks.stays }),
}));

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

async function renderHotel(hotelId: string) {
  const rendered = renderHook(() => useRoomManagement(hotelId), { wrapper });
  await waitFor(() => expect(rendered.result.current.state.loading).toBe(false));
  return rendered.result;
}

describe('useRoomManagement for one hotel of a stay', () => {
  it('loads the given hotel and lists only who booked it', async () => {
    const result = await renderHotel('addr');

    expect(result.current.state.accommodationId).toBe('addr');
    expect(result.current.state.unassignedPilgrims.map((pilgrim) => pilgrim.id)).toEqual(['yusuf']);
    expect(result.current.state.upgradeStay?.stayId).toBe('voco');
  });

  it('keeps the error of a failed run when the rooms reload', async () => {
    mocks.run.mockResolvedValue({ success: false, errors: ['Kapot.'] });
    const result = await renderHotel('addr');
    await act(() => result.current.handlers.handleStartRoomAssignment());

    await act(async () => {
      window.dispatchEvent(new CustomEvent('roomDataChanged'));
    });
    await waitFor(() => expect(result.current.state.loading).toBe(false));

    expect(result.current.state.error).toContain('Kapot.');
  });
});
