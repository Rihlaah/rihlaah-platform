import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface RoomSelectionInput {
  room_type_count_id: string;
  room_type_label: string;
  quantity: number;
  occupancy?: number;
}

interface RoomTypeCount {
  id: string;
  room_type: string;
  price_per_person: number;
  is_bookable: boolean;
  count: number;
  price_label: string;
}

export interface EnrichedRoomSelection {
  room_type_count_id: string;
  room_type: string;
  room_type_label: string;
  quantity: number;
  occupancy: number;
  unit_price_per_person: number;
}

async function fetchRoomTypeCounts(ids: string[]): Promise<Map<string, RoomTypeCount>> {
  const { data, error } = await getSupabaseAdmin()
    .from('room_type_counts')
    .select('id, room_type, price_per_person, is_bookable, count, price_label')
    .in('id', ids);

  if (error) {
    console.error('[booking/create] Error fetching room type counts:', error);
    throw new Error(`Failed to fetch room type counts: ${error.message}`);
  }

  const map = new Map<string, RoomTypeCount>();
  for (const item of data || []) {
    map.set(item.id, item as RoomTypeCount);
  }
  return map;
}

function enrichSingleRoom(
  room: RoomSelectionInput,
  roomTypeCount: RoomTypeCount,
): EnrichedRoomSelection {
  return {
    room_type_count_id: room.room_type_count_id,
    room_type: roomTypeCount.room_type,
    room_type_label: room.room_type_label,
    quantity: room.quantity,
    occupancy: room.occupancy || room.quantity,
    unit_price_per_person: roomTypeCount.price_per_person || 0,
  };
}

export async function enrichRoomPricing(
  roomSelection: RoomSelectionInput[],
): Promise<EnrichedRoomSelection[]> {
  const ids = roomSelection.map((room) => room.room_type_count_id).filter(Boolean);
  if (ids.length === 0) {
    throw new Error('No valid room_type_count_id found in room_selection');
  }

  const roomTypeCounts = await fetchRoomTypeCounts(ids);
  if (roomTypeCounts.size === 0) {
    throw new Error('No room type counts found for the selected rooms');
  }

  return roomSelection.map((room) => {
    const rtc = roomTypeCounts.get(room.room_type_count_id);
    if (!rtc) {
      throw new Error(`Room type count not found: ${room.room_type_count_id}`);
    }
    return enrichSingleRoom(room, rtc);
  });
}
