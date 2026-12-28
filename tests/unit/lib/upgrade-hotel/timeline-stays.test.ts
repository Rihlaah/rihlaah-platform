import { describe, expect, it } from 'vitest';

import { timelineStays } from '@/lib/utils/upgrade-hotels';

const VOCO = { id: 'voco', hotel_name: 'VOCO', city: 'Mekka' };
const ADDRESS = { id: 'address', hotel_name: 'The Address', city: 'Mekka', upgrade_of_id: 'voco' };
const MEDINA = { id: 'medina', hotel_name: 'Anwar', city: 'Medina', upgrade_of_id: null };
const STAYS = [VOCO, ADDRESS, MEDINA];

const upgrade = { category: 'hotel_upgrade', trip_accommodation_id: 'address' };

describe('timelineStays (card #802)', () => {
  it('shows one block per stay, naming the upgrade hotel that can be booked', () => {
    expect(timelineStays(STAYS, [upgrade])).toEqual([
      { ...VOCO, upgrade_hotel_name: 'The Address' },
      MEDINA,
    ]);
  });

  it('names no upgrade hotel without an extra that books it', () => {
    const extras = [{ category: 'dinner' }, { ...upgrade, is_active: false }];

    expect(timelineStays(STAYS, extras)).toEqual([VOCO, MEDINA]);
  });

  it('keeps a trip without upgrade hotel as it is', () => {
    expect(timelineStays([VOCO, MEDINA], [])).toEqual([VOCO, MEDINA]);
  });
});
