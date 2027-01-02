import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { isRoomCountMode } from '@/lib/utils/room-count-mode';

import type { RoomCountMode } from '@/lib/utils/room-count-mode';

/** The backend ships the column first; until it is there every trip has fixed numbers. */
const MISSING_COLUMN_CODES = ['42703', 'PGRST204'];

export function isMissingColumn(error: { code?: string }): boolean {
  return MISSING_COLUMN_CODES.includes(error.code ?? '');
}

/** Card #853: who decides how many rooms the trip has. */
export async function fetchRoomCountMode(tripId: string): Promise<RoomCountMode> {
  const { data, error } = await getSupabaseAdmin()
    .from('trips')
    .select('room_count_mode')
    .eq('id', tripId)
    .maybeSingle();
  if (error && !isMissingColumn(error)) {
    throw new Error(`Fetch Room Count Mode Error: ${error.message}`);
  }
  const mode: unknown = data?.room_count_mode;
  return isRoomCountMode(mode) ? mode : 'fixed';
}
