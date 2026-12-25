import { checkerOutcomeFor, raiseOrgAlert } from '@/lib/services/alerts/raise-org-alert';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { isHajjTrip } from '@/lib/utils/trip-type';

import type { CheckerResult } from './overdue-payments-checker';

interface UnpricedRoomCheckerResult {
  success: boolean;
  notificationsCreated: number;
  notificationsSkipped?: number;
  checked?: number;
  error?: string;
}

interface TripInfo {
  id: string;
  trip_name: string;
  organization_id: string;
  status: string;
  type?: string | null;
}

interface TripAccommodationRef {
  id: string;
  trip_id: string;
  upgrade_of_id?: string | null;
  trips: TripInfo | null;
}

interface UnpricedRoomRecord {
  id: string;
  room_type: string;
  count: number;
  price_per_person: number | null;
  accommodation_id: string;
  trip_accommodations: TripAccommodationRef | null;
}

async function fetchUnpricedRooms(): Promise<UnpricedRoomRecord[] | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('room_type_counts')
    .select(
      `id, room_type, count, price_per_person, accommodation_id,
       trip_accommodations!inner(*, trips!inner(id, trip_name, organization_id, status, type))`,
    )
    .gt('count', 0)
    .or('price_per_person.is.null,price_per_person.lte.0');

  if (error) {
    return null;
  }
  return (data as unknown as UnpricedRoomRecord[]) ?? [];
}

// Card #801: upgrade hotels are priced by their extra, not per room type.
// Card #766: Hajj trips have no prices at all.
function filterActiveRooms(rooms: UnpricedRoomRecord[]): UnpricedRoomRecord[] {
  return rooms.filter((room) => {
    if (room.trip_accommodations?.upgrade_of_id) {
      return false;
    }
    const trip = room.trip_accommodations?.trips;
    return trip && !isHajjTrip(trip) && trip.status !== 'archived' && trip.status !== 'cancelled';
  });
}

async function hasExistingUnpricedRoomAlert(tripId: string, roomType: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('org_alerts')
    .select('id, message')
    .eq('trip_id', tripId)
    .eq('title', 'Kamertype mist prijs')
    .eq('is_resolved', false);

  if (error) {
    return false;
  }

  return (data ?? []).some((alert) => alert.message?.includes(`'${roomType}'`));
}

async function createUnpricedRoomAlert(
  room: UnpricedRoomRecord,
  trip: TripInfo,
): Promise<'created' | 'skipped' | 'ignored'> {
  const outcome = await raiseOrgAlert(getSupabaseAdmin(), {
    organizationId: trip.organization_id,
    tripId: trip.id,
    category: 'financial',
    urgency: 'medium',
    title: 'Kamertype mist prijs',
    message: `Let op: Kamertype '${room.room_type}' bij reis '${trip.trip_name}' heeft voorraad maar geen prijs. Kamertype wordt nu niet getoond op boekingpagina.`,
    actionLink: `/dashboard/organisator/reizen/${trip.id}`,
  });
  return checkerOutcomeFor(outcome);
}

async function processUnpricedRoom(
  room: UnpricedRoomRecord,
): Promise<'created' | 'skipped' | 'ignored'> {
  const trip = room.trip_accommodations?.trips;
  if (!trip) {
    return 'ignored';
  }

  const alreadyAlerted = await hasExistingUnpricedRoomAlert(trip.id, room.room_type);
  if (alreadyAlerted) {
    return 'skipped';
  }

  return createUnpricedRoomAlert(room, trip);
}

export async function checkUnpricedRooms(): Promise<UnpricedRoomCheckerResult> {
  const allRooms = await fetchUnpricedRooms();
  if (allRooms === null) {
    return { success: false, error: 'Failed to fetch unpriced rooms', notificationsCreated: 0 };
  }
  if (allRooms.length === 0) {
    return { success: true, notificationsCreated: 0, notificationsSkipped: 0, checked: 0 };
  }

  const activeRooms = filterActiveRooms(allRooms);
  if (activeRooms.length === 0) {
    return {
      success: true,
      notificationsCreated: 0,
      notificationsSkipped: 0,
      checked: allRooms.length,
    };
  }

  let notificationsCreated = 0;
  let notificationsSkipped = 0;

  for (const room of activeRooms) {
    try {
      const outcome = await processUnpricedRoom(room);
      if (outcome === 'created') {
        notificationsCreated++;
      }
      if (outcome === 'skipped') {
        notificationsSkipped++;
      }
    } catch {
      // intentionally ignored
    }
  }

  return {
    success: true,
    notificationsCreated,
    notificationsSkipped,
    checked: activeRooms.length,
  };
}

export async function checkRoomingStatus(): Promise<CheckerResult> {
  return { success: true, alertsCreated: 0, alertsSkipped: 0, checked: 0 };
}
