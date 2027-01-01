import { reportRepositoryError } from '@/lib/observability/report-error';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

/**
 * Cards #865 and #867: the room RPCs accept any active admin. The platform's own rule (card #281)
 * is stricter, an admin needs a grant for the booking's organization, so it is checked first.
 */

export type RoomAccessRefusalCode = 'FORBIDDEN' | 'BOOKING_NOT_FOUND' | 'INTERNAL';

async function refusalFor(organizationId: string): Promise<'FORBIDDEN' | null> {
  try {
    await assertOrgMembership(organizationId);
    return null;
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return 'FORBIDDEN';
    }
    throw error;
  }
}

/** Why the caller may not touch the rooms of this booking, or null when they may. */
export async function roomAccessRefusal(bookingId: string): Promise<RoomAccessRefusalCode | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select('organization_id')
    .eq('id', bookingId)
    .maybeSingle();
  if (error) {
    reportRepositoryError('room-access.booking', error);
    return 'INTERNAL';
  }
  return data ? refusalFor(data.organization_id) : 'BOOKING_NOT_FOUND';
}
