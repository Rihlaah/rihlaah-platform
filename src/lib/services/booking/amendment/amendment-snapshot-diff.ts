/**
 * Pure diff between the two frozen booking snapshots of one amendment
 * (`booking_amendments.before_snapshot` / `after_snapshot`, DECISIONS B32).
 * The amendment mail renders the result as a "Was -> Is nu" table.
 */

export interface SnapshotBooking {
  booking_number?: string;
  trip_id?: string | null;
  trip_name?: string | null;
  trip_start_date?: string | null;
  trip_end_date?: string | null;
  total_amount?: number | string | null;
  discount_amount?: number | string | null;
  discount_code?: string | null;
  amendment_fees_amount?: number | string | null;
  extras_selection?: Array<Record<string, unknown>> | null;
}

export interface SnapshotPilgrim {
  booking_pilgrim_id: string;
  first_name?: string | null;
  last_name?: string | null;
  type?: string | null;
  preferred_roomtype?: string | null;
  email?: string | null;
}

export interface SnapshotPilgrimExtra {
  booking_pilgrim_id: string | null;
  extra_code: string;
  quantity: number | string;
}

export interface AmendmentSnapshot {
  booking?: SnapshotBooking | null;
  pilgrims?: SnapshotPilgrim[] | null;
  pilgrim_extras?: SnapshotPilgrimExtra[] | null;
}

export type AmendmentDiffCategory = 'person' | 'room' | 'extra' | 'discount' | 'fee';

export interface AmendmentDiffRow {
  category: AmendmentDiffCategory;
  label: string;
  was: string;
  now: string;
}

export interface AmendmentDiff {
  /** Set only when the trip changed. */
  tripChange: { from: string; to: string } | null;
  rows: AmendmentDiffRow[];
  total: { from: number; to: number };
}

const NOT_PRESENT = '-';
const ISO_DATE_LENGTH = 10;
const MONTHS_NL = [
  'januari',
  'februari',
  'maart',
  'april',
  'mei',
  'juni',
  'juli',
  'augustus',
  'september',
  'oktober',
  'november',
  'december',
];

export function formatEuro(amount: number): string {
  return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(amount);
}

function toNumber(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function personName(pilgrim: SnapshotPilgrim): string {
  const name = [pilgrim.first_name, pilgrim.last_name].filter(Boolean).join(' ').trim();
  return name || 'Onbekend';
}

function formatDay(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, ISO_DATE_LENGTH).split('-').map(Number);
  const monthName = MONTHS_NL[(month ?? 1) - 1];
  return `${day} ${monthName} ${year}`;
}

function describeTrip(booking: SnapshotBooking): string {
  const name = booking.trip_name || 'Reis';
  const { trip_start_date: start, trip_end_date: end } = booking;
  if (!start || !end) {
    return name;
  }
  return `${name} (${formatDay(start)} - ${formatDay(end)})`;
}

function diffTrip(before: SnapshotBooking, after: SnapshotBooking): AmendmentDiff['tripChange'] {
  const changed =
    Boolean(before.trip_id) && Boolean(after.trip_id) && before.trip_id !== after.trip_id;
  return changed ? { from: describeTrip(before), to: describeTrip(after) } : null;
}

function mapById(pilgrims: SnapshotPilgrim[] | null | undefined): Map<string, SnapshotPilgrim> {
  return new Map((pilgrims ?? []).map((pilgrim) => [pilgrim.booking_pilgrim_id, pilgrim]));
}

function roomOf(pilgrim: SnapshotPilgrim | undefined): string {
  return pilgrim?.preferred_roomtype || NOT_PRESENT;
}

interface PersonContext {
  before: Map<string, SnapshotPilgrim>;
  after: Map<string, SnapshotPilgrim>;
}

function diffPersons({ before, after }: PersonContext): AmendmentDiffRow[] {
  const rows: AmendmentDiffRow[] = [];
  for (const [id, pilgrim] of after) {
    const previous = before.get(id);
    if (!previous) {
      rows.push({
        category: 'person',
        label: 'Persoon toegevoegd',
        was: NOT_PRESENT,
        now: personName(pilgrim),
      });
    } else if (personName(previous) !== personName(pilgrim)) {
      rows.push({
        category: 'person',
        label: 'Persoon vervangen',
        was: personName(previous),
        now: personName(pilgrim),
      });
    }
  }
  for (const [id, pilgrim] of before) {
    if (!after.has(id)) {
      rows.push({
        category: 'person',
        label: 'Persoon verwijderd',
        was: personName(pilgrim),
        now: NOT_PRESENT,
      });
    }
  }
  return rows;
}

function diffRooms({ before, after }: PersonContext): AmendmentDiffRow[] {
  const rows: AmendmentDiffRow[] = [];
  const ids = new Set([...before.keys(), ...after.keys()]);
  for (const id of ids) {
    const previous = before.get(id);
    const current = after.get(id);
    if (roomOf(previous) !== roomOf(current)) {
      const subject = personName((current ?? previous) as SnapshotPilgrim);
      rows.push({
        category: 'room',
        label: `Kamer ${subject}`,
        was: roomOf(previous),
        now: roomOf(current),
      });
    }
  }
  return rows;
}

function extraNames(snapshot: AmendmentSnapshot): Map<string, string> {
  const names = new Map<string, string>();
  for (const line of snapshot.booking?.extras_selection ?? []) {
    const code = String(line.extra_code ?? line.code ?? '');
    const name = String(line.name ?? line.extra_name ?? '');
    if (code && name) {
      names.set(code, name);
    }
  }
  return names;
}

function quantitiesByPersonAndCode(snapshot: AmendmentSnapshot): Map<string, number> {
  const quantities = new Map<string, number>();
  for (const row of snapshot.pilgrim_extras ?? []) {
    const key = `${row.booking_pilgrim_id ?? ''}|${row.extra_code}`;
    quantities.set(key, (quantities.get(key) ?? 0) + toNumber(row.quantity));
  }
  return quantities;
}

function describeQuantity(quantity: number): string {
  return quantity > 0 ? `${quantity}x` : NOT_PRESENT;
}

function diffExtras(before: AmendmentSnapshot, after: AmendmentSnapshot): AmendmentDiffRow[] {
  const oldQuantities = quantitiesByPersonAndCode(before);
  const newQuantities = quantitiesByPersonAndCode(after);
  const names = new Map([...extraNames(before), ...extraNames(after)]);
  const people = new Map([...mapById(before.pilgrims), ...mapById(after.pilgrims)]);
  const rows: AmendmentDiffRow[] = [];
  for (const key of new Set([...oldQuantities.keys(), ...newQuantities.keys()])) {
    const [id, code] = key.split('|') as [string, string];
    const was = oldQuantities.get(key) ?? 0;
    const now = newQuantities.get(key) ?? 0;
    if (was !== now) {
      const subject =
        id && people.has(id) ? personName(people.get(id) as SnapshotPilgrim) : 'Niet toegewezen';
      rows.push({
        category: 'extra',
        label: `${names.get(code) ?? code} - ${subject}`,
        was: describeQuantity(was),
        now: describeQuantity(now),
      });
    }
  }
  return rows;
}

function describeDiscount(booking: SnapshotBooking): string {
  const amount = toNumber(booking.discount_amount);
  if (amount <= 0) {
    return NOT_PRESENT;
  }
  const code = booking.discount_code ? ` (${booking.discount_code})` : '';
  return `-${formatEuro(amount)}${code}`;
}

function diffDiscount(before: SnapshotBooking, after: SnapshotBooking): AmendmentDiffRow[] {
  const was = describeDiscount(before);
  const now = describeDiscount(after);
  return was === now ? [] : [{ category: 'discount', label: 'Korting', was, now }];
}

function diffFee(before: SnapshotBooking, after: SnapshotBooking): AmendmentDiffRow[] {
  const was = toNumber(before.amendment_fees_amount);
  const now = toNumber(after.amendment_fees_amount);
  if (was === now) {
    return [];
  }
  return [
    { category: 'fee', label: 'Wijzigingskosten', was: formatEuro(was), now: formatEuro(now) },
  ];
}

export function diffAmendmentSnapshots(
  before: AmendmentSnapshot,
  after: AmendmentSnapshot,
): AmendmentDiff {
  const oldBooking = before.booking ?? {};
  const newBooking = after.booking ?? {};
  const people = { before: mapById(before.pilgrims), after: mapById(after.pilgrims) };
  return {
    tripChange: diffTrip(oldBooking, newBooking),
    rows: [
      ...diffPersons(people),
      ...diffRooms(people),
      ...diffExtras(before, after),
      ...diffDiscount(oldBooking, newBooking),
      ...diffFee(oldBooking, newBooking),
    ],
    total: { from: toNumber(oldBooking.total_amount), to: toNumber(newBooking.total_amount) },
  };
}
