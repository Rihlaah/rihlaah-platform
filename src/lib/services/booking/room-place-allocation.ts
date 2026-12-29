/**
 * Room-place allocation over a booking's `room_selection` (card #650).
 *
 * After "Boeking wijzigen" `room_selection` holds one line per (room type, unit
 * price) whose `quantity` is the number of room places booked on it, while a
 * `booking_pilgrims` row only carries the room label (`preferred_roomtype`).
 * Persons claim places on lines by remaining quantity, so two prices for the
 * same room type stay apart. Pure, no I/O; shared by the amendment wizard and
 * the booking/invoice line builder.
 */

export interface AllocatableRoomLine {
  room_type_label?: string | null;
  room_type?: string | null;
  quantity?: number | null;
}

export interface RoomLineCapacity<Line extends AllocatableRoomLine> {
  line: Line;
  free: number;
}

function normalize(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

/** True when the line's label (or room type) equals the given room label. */
export function roomLineMatchesLabel(line: AllocatableRoomLine, label: string | null): boolean {
  const wanted = normalize(label);
  return (
    wanted !== '' &&
    (normalize(line.room_type_label) === wanted || normalize(line.room_type) === wanted)
  );
}

/** Free places per line; a line without a stored quantity has none. */
export function roomLineCapacities<Line extends AllocatableRoomLine>(
  lines: Line[],
): RoomLineCapacity<Line>[] {
  return lines.map((line) => ({ line, free: Number(line.quantity) || 0 }));
}

/**
 * Claims `places` on the first line (in order) that still has them, limited to
 * lines with `label` unless `label` is undefined (any line). Null = no line.
 */
export function claimRoomPlaces<Line extends AllocatableRoomLine>(
  capacities: RoomLineCapacity<Line>[],
  places: number,
  label: string | null | undefined,
): Line | null {
  const target = capacities.find(
    (item) =>
      item.free >= places && (label === undefined || roomLineMatchesLabel(item.line, label)),
  );
  if (!target) {
    return null;
  }
  target.free -= places;
  return target.line;
}
