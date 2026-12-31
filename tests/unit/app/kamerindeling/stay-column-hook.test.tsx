import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import { useRoomManagement } from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/use-room-management';

/**
 * Card #803: the page of a stay loads each hotel with the same hook, with its own hotel id.
 */

const mocks = vi.hoisted(() => ({
  run: vi.fn(),
  getCounts: vi.fn(async (): Promise<unknown[]> => []),
  upsert: vi.fn(),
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
  useUpsertRoomTypeCounts: () => ({ mutateAsync: mocks.upsert }),
}));
vi.mock('@/lib/database', () => ({
  tripService: { getWithDetails: async () => mocks.trip },
  roomAvailabilityService: { getByAccommodationId: async () => [] },
  roomTypeCountsService: { getByAccommodationId: mocks.getCounts },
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

  it.each(['unplaced_only', 'rebuild'] as const)('runs the hotel in the mode %s', async (mode) => {
    mocks.run.mockResolvedValue({ success: true, errors: [] });
    const result = await renderHotel('addr');

    await act(() => result.current.handlers.handleStartRoomAssignment(mode));

    expect(mocks.run).toHaveBeenLastCalledWith(['addr', 'trip-1', mode]);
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

/** An empty form saved before the stored room types are read would delete all of them. */
describe('editing the room availability before the room types are read', () => {
  async function editAndSave(result: Awaited<ReturnType<typeof renderHotel>>) {
    await act(async () => result.current.handlers.handleEditAvailability());
    await act(() => result.current.handlers.handleSaveAvailability());
  }

  it('does nothing while they load', async () => {
    mocks.getCounts.mockReturnValueOnce(new Promise(() => {}));
    const { result } = renderHook(() => useRoomManagement('addr'), { wrapper });
    await waitFor(() => expect(result.current.state.accommodation).not.toBeNull());

    await editAndSave(result);

    expect(result.current.state.roomTypeCountsLoaded).toBe(false);
    expect(result.current.state.editingAvailability).toBe(false);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it('does nothing when reading them failed', async () => {
    mocks.getCounts.mockRejectedValueOnce(new Error('HTTP 500'));
    const result = await renderHotel('addr');

    await editAndSave(result);

    expect(result.current.state.roomTypeCountsLoaded).toBe(false);
    expect(result.current.state.editingAvailability).toBe(false);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });
});
