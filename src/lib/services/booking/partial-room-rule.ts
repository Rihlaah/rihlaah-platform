// Card #652: pure rule that finds room types a booking leaves partially filled.
// No I/O here; partial-room-alert-service.ts feeds it and raises the alerts.

/** Days before the trip start by which the organizer should have settled the gap. */
export const PARTIAL_ROOM_DEADLINE_DAYS = 7;

export const PARTIAL_ROOM_TITLE_PREFIX = 'Niet volledig gevulde ';
export const PARTIAL_ROOM_TITLE_SUFFIX = 'kamer';

export interface PartialRoomOccupant {
  /** `booking_pilgrims.preferred_roomtype`; null or empty for babies. */
  roomType: string | null;
  name: string;
}

/** Capacity (`room_type_counts.places`) per accommodation, keyed by room type. */
export type RoomCapacitiesByType = ReadonlyMap<string, readonly number[]>;

export interface PartialRoomGap {
  roomType: string;
  /** Persons in the last, partially filled room. */
  remainder: number;
  places: number;
  /** Names of the persons that sit in that partially filled room. */
  names: string[];
}

export interface PartialRoomFindings {
  gaps: PartialRoomGap[];
  /** Room types that are booked but missing from `room_type_counts`. */
  unknownRoomTypes: string[];
}

export function buildPartialRoomTitle(roomType: string): string {
  return `${PARTIAL_ROOM_TITLE_PREFIX}${roomType}${PARTIAL_ROOM_TITLE_SUFFIX}`;
}

/** Inverse of buildPartialRoomTitle; null when the title is not a partial-room title. */
export function parseRoomTypeFromTitle(title: string): string | null {
  const matches =
    title.startsWith(PARTIAL_ROOM_TITLE_PREFIX) && title.endsWith(PARTIAL_ROOM_TITLE_SUFFIX);
  if (!matches) {
    return null;
  }
  const roomType = title.slice(PARTIAL_ROOM_TITLE_PREFIX.length, -PARTIAL_ROOM_TITLE_SUFFIX.length);
  return roomType.length > 0 ? roomType : null;
}

function groupByRoomType(occupants: readonly PartialRoomOccupant[]): Map<string, string[]> {
  const namesByRoomType = new Map<string, string[]>();
  for (const occupant of occupants) {
    const roomType = occupant.roomType?.trim();
    if (!roomType) {
      continue;
    }
    namesByRoomType.set(roomType, [...(namesByRoomType.get(roomType) ?? []), occupant.name]);
  }
  return namesByRoomType;
}

function isUsableCapacity(places: number): boolean {
  return Number.isInteger(places) && places > 0;
}

/** The first accommodation (in input order) whose capacity leaves a gap wins. */
function findGapFor(roomType: string, names: string[], capacities: readonly number[]) {
  for (const places of capacities.filter(isUsableCapacity)) {
    const remainder = names.length % places;
    if (places > 1 && remainder > 0) {
      return { roomType, remainder, places, names: names.slice(-remainder) };
    }
  }
  return null;
}

export function findPartialRooms(
  occupants: readonly PartialRoomOccupant[],
  capacitiesByType: RoomCapacitiesByType,
): PartialRoomFindings {
  const findings: PartialRoomFindings = { gaps: [], unknownRoomTypes: [] };
  for (const [roomType, names] of groupByRoomType(occupants)) {
    const capacities = capacitiesByType.get(roomType)?.filter(isUsableCapacity) ?? [];
    if (capacities.length === 0) {
      findings.unknownRoomTypes.push(roomType);
      continue;
    }
    const gap = findGapFor(roomType, names, capacities);
    if (gap) {
      findings.gaps.push(gap);
    }
  }
  return findings;
}

const MILLISECONDS_PER_DAY = 86_400_000;
const ISO_DATE_LENGTH = 'YYYY-MM-DD'.length;

/** `startDate` is a YYYY-MM-DD date; returns start minus the deadline days as dd-mm-yyyy. */
export function formatPartialRoomDeadline(startDate: string): string | null {
  const start = new Date(`${startDate.slice(0, ISO_DATE_LENGTH)}T00:00:00Z`);
  if (Number.isNaN(start.getTime())) {
    return null;
  }
  const deadline = new Date(start.getTime() - PARTIAL_ROOM_DEADLINE_DAYS * MILLISECONDS_PER_DAY);
  const day = String(deadline.getUTCDate()).padStart(2, '0');
  const month = String(deadline.getUTCMonth() + 1).padStart(2, '0');
  return `${day}-${month}-${deadline.getUTCFullYear()}`;
}

export interface PartialRoomMessageInput {
  bookingNumber: string;
  gap: PartialRoomGap;
  mainBookerName: string;
  /** dd-mm-yyyy, or null when the trip has no usable start date. */
  deadline: string | null;
}

export function buildPartialRoomMessage(input: PartialRoomMessageInput): string {
  const { bookingNumber, gap, mainBookerName, deadline } = input;
  const base =
    `Boeking ${bookingNumber} bevat een ${gap.roomType}kamer die niet volledig gevuld is: ` +
    `${gap.remainder} van de ${gap.places} plekken is geboekt (${gap.names.join(', ')}). ` +
    `Neem contact op met hoofdboeker ${mainBookerName} over een mogelijke kameraanpassing. ` +
    'Pas de boeking aan, annuleer, of deel de pelgrim(en) handmatig in bij een andere boeking.';
  return deadline ? `${base} Uiterste datum: ${deadline}.` : base;
}
