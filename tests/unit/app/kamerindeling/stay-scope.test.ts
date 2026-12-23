import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { Pilgrim } from '@/lib/types';

import {
  loadStayScope,
  unplacedPilgrims,
} from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/stay-scope';

const getUpgradeStayAction = vi.fn();
const getByAccommodationId = vi.fn();

vi.mock('@/lib/actions/upgrade-stay', () => ({
  getUpgradeStayAction: (...args: unknown[]) => getUpgradeStayAction(...args),
}));
vi.mock('@/lib/database', () => ({
  roomAvailabilityService: {
    getByAccommodationId: (...args: unknown[]) => getByAccommodationId(...args),
  },
}));

const HOTELS = [
  { id: 'voco', city: 'Mekka', upgrade_of_id: null },
  { id: 'addr', city: 'Mekka', upgrade_of_id: 'voco' },
  { id: 'med', city: 'Medina', upgrade_of_id: null },
];
const PILGRIMS = [{ id: 'adam' }, { id: 'yusuf' }, { id: 'fatima' }] as Pilgrim[];

function stay(pilgrimId: string, booked: string) {
  return { pilgrimId, bookedAccommodationId: booked };
}

beforeEach(() => {
  vi.clearAllMocks();
  getUpgradeStayAction.mockResolvedValue({
    stayId: 'voco',
    stays: [stay('adam', 'voco'), stay('yusuf', 'addr'), stay('fatima', 'voco')],
  });
  getByAccommodationId.mockResolvedValue([{ assignments: [{ pilgrim_id: 'fatima' }] }]);
});

describe('unplaced pilgrims of a hotel', () => {
  it('lists who booked this hotel and has no room in any hotel of the stay', async () => {
    const scope = await loadStayScope(HOTELS, 'voco', 'trip-1');

    expect(getByAccommodationId).toHaveBeenCalledWith('addr');
    expect(unplacedPilgrims(PILGRIMS, new Set(), scope)).toEqual([{ id: 'adam' }]);
  });

  it('lists everybody without a room for a city with one hotel, without extra reads', async () => {
    const scope = await loadStayScope(HOTELS, 'med', 'trip-1');

    expect(scope).toBeNull();
    expect(getUpgradeStayAction).not.toHaveBeenCalled();
    expect(unplacedPilgrims(PILGRIMS, new Set(['adam']), scope)).toEqual([
      { id: 'yusuf' },
      { id: 'fatima' },
    ]);
  });
});
