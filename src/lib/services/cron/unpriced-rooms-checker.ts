import { checkerOutcomeFor, raiseOrgAlert } from '@/lib/services/alerts/raise-org-alert';
import { isMissingColumn } from '@/lib/services/room-assignment/room-count-mode-fetch-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  type PricedRoomRecord,
  type RoomTypeAlert,
  roomTypesToAlert,
  selectAlertableRooms,
  type UnpricedRoomRecord,
} from './unpriced-room-types';

import type { CheckerResult } from './overdue-payments-checker';

// PostgREST caps a response; a cut-off read would raise alerts for priced room types.
const PRICED_ROOMS_PAGE_SIZE = 1000;
// The trip ids travel in the request URL, which is limited in length.
const PRICED_ROOMS_TRIPS_PER_READ = 100;

interface UnpricedRoomCheckerResult {
  success: boolean;
  notificationsCreated: number;
  notificationsSkipped?: number;
  checked?: number;
  error?: string;
}

const UNPRICED_ROOM_COLUMNS = `id, room_type, count, price_per_person, accommodation_id,
  trip_accommodations!inner(*, trips!inner(id, trip_name, organization_id, status, type))`;
const WITHOUT_PRICE = 'price_per_person.is.null,price_per_person.lte.0';

async function fetchUnpricedTypesWithRooms(): Promise<UnpricedRoomRecord[] | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('room_type_counts')
    .select(UNPRICED_ROOM_COLUMNS)
    .gt('count', 0)
    .or(WITHOUT_PRICE);
  return error ? null : ((data as unknown as UnpricedRoomRecord[]) ?? []);
}

/** Card #853: while the bookings decide the rooms, a room type is on sale before it has any. */
async function fetchUnpricedTypesWithoutRooms(): Promise<UnpricedRoomRecord[] | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('room_type_counts')
    .select(UNPRICED_ROOM_COLUMNS)
    .eq('count', 0)
    .eq('trip_accommodations.trips.room_count_mode', 'from_bookings')
    .or(WITHOUT_PRICE);
  if (error) {
    return isMissingColumn(error) ? [] : null;
  }
  return (data as unknown as UnpricedRoomRecord[]) ?? [];
}

async function fetchUnpricedRooms(): Promise<UnpricedRoomRecord[] | null> {
  const [withRooms, withoutRooms] = await Promise.all([
    fetchUnpricedTypesWithRooms(),
    fetchUnpricedTypesWithoutRooms(),
  ]);
  return withRooms && withoutRooms ? [...withRooms, ...withoutRooms] : null;
}

function fetchPricedRoomsPage(tripIds: string[], from: number) {
  return (
    getSupabaseAdmin()
      .from('room_type_counts')
      // `*` so the read keeps working on a database without the upgrade column.
      .select('room_type, price_per_person, trip_accommodations!inner(*)')
      .gt('price_per_person', 0)
      .in('trip_accommodations.trip_id', tripIds)
      .order('id')
      .range(from, from + PRICED_ROOMS_PAGE_SIZE - 1)
  );
}

async function fetchPricedRoomsChunk(tripIds: string[]): Promise<PricedRoomRecord[] | null> {
  const rooms: PricedRoomRecord[] = [];
  for (let from = 0; ; from += PRICED_ROOMS_PAGE_SIZE) {
    const { data, error } = await fetchPricedRoomsPage(tripIds, from);
    if (error) {
      return null;
    }
    const page = (data ?? []) as unknown as PricedRoomRecord[];
    rooms.push(...page);
    if (page.length < PRICED_ROOMS_PAGE_SIZE) {
      return rooms;
    }
  }
}

function chunkTripIds(tripIds: string[]): string[][] {
  const size = PRICED_ROOMS_TRIPS_PER_READ;
  return Array.from({ length: Math.ceil(tripIds.length / size) }, (_, index) =>
    tripIds.slice(index * size, (index + 1) * size),
  );
}

async function fetchPricedRooms(tripIds: string[]): Promise<PricedRoomRecord[] | null> {
  const rooms: PricedRoomRecord[] = [];
  for (const chunk of chunkTripIds(tripIds)) {
    const chunkRooms = await fetchPricedRoomsChunk(chunk);
    if (chunkRooms === null) {
      return null;
    }
    rooms.push(...chunkRooms);
  }
  return rooms;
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

async function createUnpricedRoomAlert({
  trip,
  roomType,
  hasRooms,
}: RoomTypeAlert): Promise<'created' | 'skipped' | 'ignored'> {
  const outcome = await raiseOrgAlert(getSupabaseAdmin(), {
    organizationId: trip.organization_id,
    tripId: trip.id,
    category: 'financial',
    urgency: 'medium',
    title: 'Kamertype mist prijs',
    message: `Let op: Kamertype '${roomType}' bij reis '${trip.trip_name}' ${hasRooms ? 'heeft voorraad maar geen prijs' : 'heeft geen prijs'}. Kamertype wordt nu niet getoond op boekingpagina.`,
    actionLink: `/dashboard/organisator/reizen/${trip.id}`,
  });
  return checkerOutcomeFor(outcome);
}

async function processRoomType(alert: RoomTypeAlert): Promise<'created' | 'skipped' | 'ignored'> {
  const alreadyAlerted = await hasExistingUnpricedRoomAlert(alert.trip.id, alert.roomType);
  if (alreadyAlerted) {
    return 'skipped';
  }

  return createUnpricedRoomAlert(alert);
}

export async function checkUnpricedRooms(): Promise<UnpricedRoomCheckerResult> {
  const allRooms = await fetchUnpricedRooms();
  if (allRooms === null) {
    return { success: false, error: 'Failed to fetch unpriced rooms', notificationsCreated: 0 };
  }
  if (allRooms.length === 0) {
    return { success: true, notificationsCreated: 0, notificationsSkipped: 0, checked: 0 };
  }

  const activeRooms = selectAlertableRooms(allRooms);
  if (activeRooms.length === 0) {
    return {
      success: true,
      notificationsCreated: 0,
      notificationsSkipped: 0,
      checked: allRooms.length,
    };
  }

  const tripIds = activeRooms.map((room) => room.trip_accommodations!.trip_id);
  const pricedRooms = await fetchPricedRooms([...new Set(tripIds)]);
  if (pricedRooms === null) {
    return { success: false, error: 'Failed to fetch priced rooms', notificationsCreated: 0 };
  }

  let notificationsCreated = 0;
  let notificationsSkipped = 0;

  for (const alert of roomTypesToAlert(activeRooms, pricedRooms)) {
    try {
      const outcome = await processRoomType(alert);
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
