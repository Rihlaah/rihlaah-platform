import { raiseOrgAlert } from '@/lib/services/alerts/raise-org-alert';
import {
  buildPartialRoomMessage,
  buildPartialRoomTitle,
  findPartialRooms,
  formatPartialRoomDeadline,
  parsePartialRoomTitle,
  PARTIAL_ROOM_TITLE_PREFIX,
  type PartialRoomFindings,
  type PartialRoomGap,
  type PartialRoomOccupant,
  type RoomCapacitiesByType,
} from '@/lib/services/booking/partial-room-rule';
import {
  type AlertHotel,
  findStayGaps,
  hasUnassignedUpgrades,
  type HotelCapacityRow,
  type UpgradeHolding,
  upgradeHotelByPerson,
} from '@/lib/services/booking/partial-room-stays';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Card #652: after complete-profile, tell the organizer about rooms that the
// booking leaves partially filled. Best-effort: nothing here may throw.

type SupabaseAdmin = ReturnType<typeof getSupabaseAdmin>;

interface BookingRoomFacts {
  bookingId: string;
  bookingNumber: string;
  organizationId: string;
  tripId: string;
  tripStartDate: string | null;
  mainBookerName: string;
  occupants: PartialRoomOccupant[];
  /** Card #804: what the upgrade check needs. */
  personIds: string[];
  extrasSelection: unknown;
  isCancelled: boolean;
}

interface BookingRoomRow {
  id: string;
  booking_number: string;
  organization_id: string;
  trip_id: string;
  trip: { start_date: string | null } | null;
  booking_status?: string | null;
  extras_selection?: unknown;
  booking_pilgrims: Array<{
    id: string;
    type: string | null;
    first_name: string | null;
    last_name: string | null;
    preferred_roomtype: string | null;
  }>;
}

function fullName(person: { first_name: string | null; last_name: string | null }): string {
  return `${person.first_name ?? ''} ${person.last_name ?? ''}`.trim();
}

function toBookingRoomFacts(row: BookingRoomRow): BookingRoomFacts {
  const pilgrims = row.booking_pilgrims ?? [];
  const mainBooker = pilgrims.find((pilgrim) => pilgrim.type === 'main') ?? pilgrims[0];
  return {
    bookingId: row.id,
    bookingNumber: row.booking_number,
    organizationId: row.organization_id,
    tripId: row.trip_id,
    tripStartDate: row.trip?.start_date ?? null,
    mainBookerName: mainBooker ? fullName(mainBooker) : '',
    occupants: pilgrims.map((pilgrim) => ({
      roomType: pilgrim.preferred_roomtype,
      name: fullName(pilgrim),
    })),
    personIds: pilgrims.map((pilgrim) => pilgrim.id),
    extrasSelection: row.extras_selection,
    isCancelled: row.booking_status === 'cancelled',
  };
}

async function fetchBookingRoomFacts(
  supabase: SupabaseAdmin,
  bookingId: string,
): Promise<BookingRoomFacts> {
  const { data, error } = await supabase
    .from('bookings')
    .select(
      `id, booking_number, booking_status, extras_selection, organization_id, trip_id,
       trip:trips!left(start_date),
       booking_pilgrims(id, type, first_name, last_name, preferred_roomtype)`,
    )
    .eq('id', bookingId)
    .single();
  if (error || !data) {
    throw new Error(`booking ${bookingId} not readable: ${error?.message ?? 'no data'}`);
  }
  return toBookingRoomFacts(data as unknown as BookingRoomRow);
}

async function fetchCapacityRows(
  supabase: SupabaseAdmin,
  tripId: string,
): Promise<HotelCapacityRow[]> {
  const { data, error } = await supabase
    .from('room_type_counts')
    .select('accommodation_id, room_type, places, trip_accommodations!inner(trip_id)')
    .eq('trip_accommodations.trip_id', tripId);
  if (error) {
    throw new Error(`room_type_counts not readable: ${error.message}`);
  }
  return (data ?? []) as unknown as HotelCapacityRow[];
}

function capacitiesByType(rows: HotelCapacityRow[]): RoomCapacitiesByType {
  const capacities = new Map<string, number[]>();
  for (const row of rows) {
    capacities.set(row.room_type, [...(capacities.get(row.room_type) ?? []), row.places ?? 0]);
  }
  return capacities;
}

async function fetchTripHotels(supabase: SupabaseAdmin, tripId: string): Promise<AlertHotel[]> {
  const { data, error } = await supabase
    .from('trip_accommodations')
    // `*` so the read keeps working on a database without the upgrade column.
    .select('*')
    .eq('trip_id', tripId);
  if (error) {
    throw new Error(`trip_accommodations not readable: ${error.message}`);
  }
  return (data ?? []) as AlertHotel[];
}

async function fetchUpgradeHoldings(
  supabase: SupabaseAdmin,
  bookingId: string,
): Promise<UpgradeHolding[]> {
  const { data, error } = await supabase
    .from('booking_pilgrim_extras')
    .select('booking_pilgrim_id, extra_code, quantity')
    .eq('booking_id', bookingId);
  if (error) {
    throw new Error(`booking_pilgrim_extras not readable: ${error.message}`);
  }
  return (data ?? []) as UpgradeHolding[];
}

interface BookingCheck {
  facts: BookingRoomFacts;
  findings: PartialRoomFindings;
  /** Card #804: the trip has an upgrade hotel, so every hotel is checked and named. */
  perHotel: boolean;
  holdsUpgrade: boolean;
  /** Who sleeps where is not known yet (or no longer matters): change nothing. */
  deferred: boolean;
}

async function checkPerHotel(
  supabase: SupabaseAdmin,
  facts: BookingRoomFacts,
  trip: { hotels: AlertHotel[]; capacities: HotelCapacityRow[] },
): Promise<BookingCheck> {
  const holdings = await fetchUpgradeHoldings(supabase, facts.bookingId);
  const upgradeHotelOf = upgradeHotelByPerson(facts.extrasSelection, holdings);
  const occupants = facts.occupants.map((occupant, index) => ({
    ...occupant,
    id: facts.personIds[index],
  }));
  return {
    facts,
    findings: findStayGaps({ ...trip, occupants, upgradeHotelOf }),
    perHotel: true,
    holdsUpgrade: upgradeHotelOf.size > 0,
    deferred: facts.isCancelled || hasUnassignedUpgrades(facts.extrasSelection, holdings),
  };
}

async function evaluateBooking(supabase: SupabaseAdmin, bookingId: string): Promise<BookingCheck> {
  const facts = await fetchBookingRoomFacts(supabase, bookingId);
  const [hotels, capacities] = await Promise.all([
    fetchTripHotels(supabase, facts.tripId),
    fetchCapacityRows(supabase, facts.tripId),
  ]);
  const check = hotels.some((hotel) => hotel.upgrade_of_id)
    ? await checkPerHotel(supabase, facts, { hotels, capacities })
    : {
        facts,
        findings: findPartialRooms(facts.occupants, capacitiesByType(capacities)),
        perHotel: false,
        holdsUpgrade: false,
        deferred: false,
      };
  for (const roomType of check.findings.unknownRoomTypes) {
    console.warn(
      `partial-room check: room type "${roomType}" of booking ${bookingId} is not in room_type_counts; no alert raised`,
    );
  }
  return check;
}

function gapTitle(gap: PartialRoomGap): string {
  return buildPartialRoomTitle(gap.roomType, gap.hotelName);
}

function gapMessage(facts: BookingRoomFacts, gap: PartialRoomGap): string {
  const deadline = facts.tripStartDate ? formatPartialRoomDeadline(facts.tripStartDate) : null;
  const { bookingNumber, mainBookerName } = facts;
  return buildPartialRoomMessage({ bookingNumber, gap, mainBookerName, deadline });
}

async function raiseGapAlert(
  supabase: SupabaseAdmin,
  facts: BookingRoomFacts,
  gap: PartialRoomGap,
): Promise<void> {
  await raiseOrgAlert(supabase, {
    organizationId: facts.organizationId,
    tripId: facts.tripId,
    bookingId: facts.bookingId,
    pilgrimId: null,
    category: 'operational',
    urgency: 'medium',
    title: gapTitle(gap),
    message: gapMessage(facts, gap),
    actionLink: `/dashboard/organisator/boekingen/${facts.bookingId}`,
  });
}

interface OpenPartialRoomAlert {
  id: string;
  title: string;
  message?: string;
}

async function fetchOpenPartialRoomAlerts(
  supabase: SupabaseAdmin,
  bookingId: string,
): Promise<OpenPartialRoomAlert[]> {
  const { data, error } = await supabase
    .from('org_alerts')
    .select('id, title, message')
    .eq('booking_id', bookingId)
    .eq('category', 'operational')
    .eq('is_resolved', false)
    .like('title', `${PARTIAL_ROOM_TITLE_PREFIX}%`);
  if (error) {
    throw new Error(`org_alerts not readable: ${error.message}`);
  }
  return ((data ?? []) as OpenPartialRoomAlert[]).filter((alert) =>
    parsePartialRoomTitle(alert.title),
  );
}

/**
 * The open alerts without a gap left. A title without a hotel on a trip with an upgrade hotel
 * stays while the room type has a gap, unless `replaceUnnamed`: then the named alerts take over.
 */
function selectFilledAlertIds(
  alerts: OpenPartialRoomAlert[],
  { findings, perHotel }: BookingCheck,
  replaceUnnamed: boolean,
): string[] {
  const openTitles = new Set(findings.gaps.map(gapTitle));
  const openRoomTypes = new Set(findings.gaps.map((gap) => gap.roomType));
  return alerts
    .filter((alert) => {
      const parsed = parsePartialRoomTitle(alert.title);
      if (!parsed || findings.unknownRoomTypes.includes(parsed.roomType)) {
        return false;
      }
      if (parsed.hotelName !== null) {
        return !openTitles.has(alert.title);
      }
      return (perHotel && replaceUnnamed) || !openRoomTypes.has(parsed.roomType);
    })
    .map((alert) => alert.id);
}

async function closeAlerts(supabase: SupabaseAdmin, ids: string[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }
  const { error } = await supabase
    .from('org_alerts')
    .update({ is_resolved: true, resolved_at: new Date().toISOString(), resolved_by: null })
    .in('id', ids);
  if (error) {
    throw new Error(`org_alerts update failed: ${error.message}`);
  }
}

/** An open alert keeps its title, but the number of places in it may have changed. */
async function refreshMessages(
  supabase: SupabaseAdmin,
  alerts: OpenPartialRoomAlert[],
  { facts, findings }: BookingCheck,
): Promise<void> {
  for (const gap of findings.gaps) {
    const open = alerts.find((alert) => alert.title === gapTitle(gap));
    const message = gapMessage(facts, gap);
    if (open && open.message !== message) {
      await supabase.from('org_alerts').update({ message }).eq('id', open.id);
    }
  }
}

async function raiseGapAlerts(supabase: SupabaseAdmin, check: BookingCheck): Promise<void> {
  for (const gap of check.findings.gaps) {
    await raiseGapAlert(supabase, check.facts, gap);
  }
}

/** Card #804: closes what is filled, updates what stays and raises what is new. */
async function syncAlerts(
  supabase: SupabaseAdmin,
  check: BookingCheck,
  alerts: OpenPartialRoomAlert[],
): Promise<void> {
  await closeAlerts(supabase, selectFilledAlertIds(alerts, check, true));
  await refreshMessages(supabase, alerts, check);
  await raiseGapAlerts(supabase, check);
}

/**
 * Raises one alert per room type with a gap; on a trip with an upgrade hotel one per hotel, and
 * the alerts that are filled by now are closed. Never throws.
 */
export async function raisePartialRoomAlertsIfNeeded(bookingId: string): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    const check = await evaluateBooking(supabase, bookingId);
    if (check.deferred) {
      return;
    }
    if (check.perHotel) {
      await syncAlerts(supabase, check, await fetchOpenPartialRoomAlerts(supabase, bookingId));
    } else {
      await raiseGapAlerts(supabase, check);
    }
  } catch (error) {
    console.error(`partial-room alert check failed for booking ${bookingId}`, error);
  }
}

/**
 * Resolve-only: closes the booking's open partial-room alerts whose room type (and hotel) no
 * longer has a gap (resolved_by stays null = closed by the system). Never creates alerts and
 * never throws.
 */
export async function resolvePartialRoomAlertsIfFilled(bookingId: string): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    const alerts = await fetchOpenPartialRoomAlerts(supabase, bookingId);
    if (alerts.length === 0) {
      return;
    }
    const check = await evaluateBooking(supabase, bookingId);
    if (!check.deferred) {
      await closeAlerts(supabase, selectFilledAlertIds(alerts, check, false));
    }
  } catch (error) {
    console.error(`partial-room alert resolve failed for booking ${bookingId}`, error);
  }
}

/**
 * Call it after a booking amendment is applied. A split booking gets its alerts per hotel; every
 * other booking is only resolved, as before card #804. Never throws.
 */
export async function syncPartialRoomAlertsAfterAmendment(bookingId: string): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    const alerts = await fetchOpenPartialRoomAlerts(supabase, bookingId);
    const check = await evaluateBooking(supabase, bookingId);
    if (check.deferred) {
      return;
    }
    if (check.perHotel && (check.holdsUpgrade || alerts.length > 0)) {
      await syncAlerts(supabase, check, alerts);
    } else {
      await closeAlerts(supabase, selectFilledAlertIds(alerts, check, false));
    }
  } catch (error) {
    console.error(`partial-room alert sync failed for booking ${bookingId}`, error);
  }
}
