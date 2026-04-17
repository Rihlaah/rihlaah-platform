import { getSupabaseAdmin } from '@/lib/supabase/admin';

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
  reisnaam: string;
  organisatie_id: string;
  status: string;
}

interface TripAccommodationRef {
  id: string;
  trip_id: string;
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
       trip_accommodations!inner(id, trip_id, trips!inner(id, reisnaam, organisatie_id, status))`,
    )
    .gt('count', 0)
    .or('price_per_person.is.null,price_per_person.lte.0');

  if (error) {
    console.error('[UnpricedRooms] Error fetching unpriced rooms:', error);
    return null;
  }
  return (data as unknown as UnpricedRoomRecord[]) ?? [];
}

function filterActiveRooms(rooms: UnpricedRoomRecord[]): UnpricedRoomRecord[] {
  return rooms.filter((room) => {
    const trip = room.trip_accommodations?.trips;
    return trip && trip.status !== 'gearchiveerd' && trip.status !== 'geannuleerd';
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
    console.error(`[UnpricedRooms] Error checking existing alerts for trip ${tripId}:`, error);
    return false;
  }

  return (data ?? []).some((alert) => alert.message?.includes(`'${roomType}'`));
}

async function createUnpricedRoomAlert(room: UnpricedRoomRecord, trip: TripInfo): Promise<boolean> {
  const { error } = await getSupabaseAdmin()
    .from('org_alerts')
    .insert({
      organisatie_id: trip.organisatie_id,
      trip_id: trip.id,
      category: 'financieel',
      urgency: 'middel',
      title: 'Kamertype mist prijs',
      message: `Let op: Kamertype '${room.room_type}' bij reis '${trip.reisnaam}' heeft voorraad maar geen prijs. Kamertype wordt nu niet getoond op boekingpagina.`,
      action_link: `/dashboard/organisator/reizen/${trip.id}`,
      is_resolved: false,
    });

  if (error) {
    console.error(
      `[UnpricedRooms] Error creating alert for trip ${trip.id} room ${room.room_type}:`,
      error,
    );
    return false;
  }
  return true;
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

  const created = await createUnpricedRoomAlert(room, trip);
  return created ? 'created' : 'ignored';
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
    } catch (error: unknown) {
      console.error(`[UnpricedRooms] Error processing room ${room.id}:`, error);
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
