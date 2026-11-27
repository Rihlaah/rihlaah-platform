import { raiseOrgAlert } from '@/lib/services/alerts/raise-org-alert';
import {
  buildPartialRoomMessage,
  buildPartialRoomTitle,
  findPartialRooms,
  formatPartialRoomDeadline,
  parseRoomTypeFromTitle,
  PARTIAL_ROOM_TITLE_PREFIX,
  PARTIAL_ROOM_TITLE_SUFFIX,
  type PartialRoomFindings,
  type PartialRoomGap,
  type PartialRoomOccupant,
  type RoomCapacitiesByType,
} from '@/lib/services/booking/partial-room-rule';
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
}

interface BookingRoomRow {
  id: string;
  booking_number: string;
  organization_id: string;
  trip_id: string;
  trip: { start_date: string | null } | null;
  booking_pilgrims: Array<{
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
  };
}

async function fetchBookingRoomFacts(
  supabase: SupabaseAdmin,
  bookingId: string,
): Promise<BookingRoomFacts> {
  const { data, error } = await supabase
    .from('bookings')
    .select(
      `id, booking_number, organization_id, trip_id,
       trip:trips!left(start_date),
       booking_pilgrims(type, first_name, last_name, preferred_roomtype)`,
    )
    .eq('id', bookingId)
    .single();
  if (error || !data) {
    throw new Error(`booking ${bookingId} not readable: ${error?.message ?? 'no data'}`);
  }
  return toBookingRoomFacts(data as unknown as BookingRoomRow);
}

async function fetchRoomCapacities(
  supabase: SupabaseAdmin,
  tripId: string,
): Promise<RoomCapacitiesByType> {
  const { data, error } = await supabase
    .from('room_type_counts')
    .select('room_type, places, trip_accommodations!inner(trip_id)')
    .eq('trip_accommodations.trip_id', tripId);
  if (error) {
    throw new Error(`room_type_counts not readable: ${error.message}`);
  }
  const capacities = new Map<string, number[]>();
  for (const row of (data ?? []) as Array<{ room_type: string; places: number | null }>) {
    capacities.set(row.room_type, [...(capacities.get(row.room_type) ?? []), row.places ?? 0]);
  }
  return capacities;
}

async function evaluateBooking(
  supabase: SupabaseAdmin,
  bookingId: string,
): Promise<{ facts: BookingRoomFacts; findings: PartialRoomFindings }> {
  const facts = await fetchBookingRoomFacts(supabase, bookingId);
  const capacities = await fetchRoomCapacities(supabase, facts.tripId);
  const findings = findPartialRooms(facts.occupants, capacities);
  for (const roomType of findings.unknownRoomTypes) {
    console.warn(
      `partial-room check: room type "${roomType}" of booking ${bookingId} is not in room_type_counts; no alert raised`,
    );
  }
  return { facts, findings };
}

async function raiseGapAlert(
  supabase: SupabaseAdmin,
  facts: BookingRoomFacts,
  gap: PartialRoomGap,
): Promise<void> {
  const deadline = facts.tripStartDate ? formatPartialRoomDeadline(facts.tripStartDate) : null;
  await raiseOrgAlert(supabase, {
    organizationId: facts.organizationId,
    tripId: facts.tripId,
    bookingId: facts.bookingId,
    pilgrimId: null,
    category: 'operational',
    urgency: 'medium',
    title: buildPartialRoomTitle(gap.roomType),
    message: buildPartialRoomMessage({
      bookingNumber: facts.bookingNumber,
      gap,
      mainBookerName: facts.mainBookerName,
      deadline,
    }),
    actionLink: `/dashboard/organisator/boekingen/${facts.bookingId}`,
  });
}

/** Raises one alert per room type with a gap. Never throws. */
export async function raisePartialRoomAlertsIfNeeded(bookingId: string): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    const { facts, findings } = await evaluateBooking(supabase, bookingId);
    for (const gap of findings.gaps) {
      await raiseGapAlert(supabase, facts, gap);
    }
  } catch (error) {
    console.error(`partial-room alert check failed for booking ${bookingId}`, error);
  }
}

interface OpenPartialRoomAlert {
  id: string;
  title: string;
}

async function fetchOpenPartialRoomAlerts(
  supabase: SupabaseAdmin,
  bookingId: string,
): Promise<OpenPartialRoomAlert[]> {
  const { data, error } = await supabase
    .from('org_alerts')
    .select('id, title')
    .eq('booking_id', bookingId)
    .eq('category', 'operational')
    .eq('is_resolved', false)
    .like('title', `${PARTIAL_ROOM_TITLE_PREFIX}%${PARTIAL_ROOM_TITLE_SUFFIX}`);
  if (error) {
    throw new Error(`org_alerts not readable: ${error.message}`);
  }
  return (data ?? []) as OpenPartialRoomAlert[];
}

function selectFilledAlertIds(
  alerts: OpenPartialRoomAlert[],
  findings: PartialRoomFindings,
): string[] {
  const stillOpenRoomTypes = new Set([
    ...findings.gaps.map((gap) => gap.roomType),
    ...findings.unknownRoomTypes,
  ]);
  return alerts
    .filter((alert) => {
      const roomType = parseRoomTypeFromTitle(alert.title);
      return roomType !== null && !stillOpenRoomTypes.has(roomType);
    })
    .map((alert) => alert.id);
}

/**
 * Resolve-only: closes the booking's open partial-room alerts whose room type no
 * longer has a gap (resolved_by stays null = closed by the system). Never creates
 * alerts and never throws. Call it after a booking amendment is applied.
 */
export async function resolvePartialRoomAlertsIfFilled(bookingId: string): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    const alerts = await fetchOpenPartialRoomAlerts(supabase, bookingId);
    if (alerts.length === 0) {
      return;
    }
    const { findings } = await evaluateBooking(supabase, bookingId);
    const filledAlertIds = selectFilledAlertIds(alerts, findings);
    if (filledAlertIds.length === 0) {
      return;
    }
    const { error } = await supabase
      .from('org_alerts')
      .update({ is_resolved: true, resolved_at: new Date().toISOString(), resolved_by: null })
      .in('id', filledAlertIds);
    if (error) {
      throw new Error(`org_alerts update failed: ${error.message}`);
    }
  } catch (error) {
    console.error(`partial-room alert resolve failed for booking ${bookingId}`, error);
  }
}
