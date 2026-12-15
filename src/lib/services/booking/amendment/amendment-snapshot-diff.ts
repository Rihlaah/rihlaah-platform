import { DUTCH_EMAIL_LANGUAGE, type EmailLanguage } from '@/lib/email/email-language';
import { formatCalendarDate, formatCurrency } from '@/lib/i18n/format';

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

// Card #703: the fixed words of the table (labels, "Onbekend", dates, amounts)
// are written in the language of the recipient; without one they stay Dutch.
// Names, room types and extras are typed by people and stay as typed.

export function formatEuro(amount: number, language: EmailLanguage = DUTCH_EMAIL_LANGUAGE): string {
  return formatCurrency(amount, language.locale);
}

function toNumber(value: number | string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function personName(pilgrim: SnapshotPilgrim, language: EmailLanguage): string {
  const name = [pilgrim.first_name, pilgrim.last_name].filter(Boolean).join(' ').trim();
  return name || language.translate('bookingAmendment.unknownPerson');
}

function formatDay(isoDate: string, language: EmailLanguage): string {
  return formatCalendarDate(isoDate.slice(0, ISO_DATE_LENGTH), language.locale);
}

function describeTrip(booking: SnapshotBooking, language: EmailLanguage): string {
  const name = booking.trip_name || language.translate('common.fallbackTripName');
  const { trip_start_date: start, trip_end_date: end } = booking;
  if (!start || !end) {
    return name;
  }
  return language.translate('bookingAmendment.tripDescription', {
    name,
    start: formatDay(start, language),
    end: formatDay(end, language),
  });
}

function diffTrip(
  before: SnapshotBooking,
  after: SnapshotBooking,
  language: EmailLanguage,
): AmendmentDiff['tripChange'] {
  const changed =
    Boolean(before.trip_id) && Boolean(after.trip_id) && before.trip_id !== after.trip_id;
  return changed
    ? { from: describeTrip(before, language), to: describeTrip(after, language) }
    : null;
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

function diffPersons(
  { before, after }: PersonContext,
  language: EmailLanguage,
): AmendmentDiffRow[] {
  const { translate } = language;
  const rows: AmendmentDiffRow[] = [];
  for (const [id, pilgrim] of after) {
    const previous = before.get(id);
    if (!previous) {
      rows.push({
        category: 'person',
        label: translate('bookingAmendment.personAdded'),
        was: NOT_PRESENT,
        now: personName(pilgrim, language),
      });
    } else if (personName(previous, language) !== personName(pilgrim, language)) {
      rows.push({
        category: 'person',
        label: translate('bookingAmendment.personReplaced'),
        was: personName(previous, language),
        now: personName(pilgrim, language),
      });
    }
  }
  for (const [id, pilgrim] of before) {
    if (!after.has(id)) {
      rows.push({
        category: 'person',
        label: translate('bookingAmendment.personRemoved'),
        was: personName(pilgrim, language),
        now: NOT_PRESENT,
      });
    }
  }
  return rows;
}

function diffRooms({ before, after }: PersonContext, language: EmailLanguage): AmendmentDiffRow[] {
  const rows: AmendmentDiffRow[] = [];
  const ids = new Set([...before.keys(), ...after.keys()]);
  for (const id of ids) {
    const previous = before.get(id);
    const current = after.get(id);
    if (roomOf(previous) !== roomOf(current)) {
      const subject = personName((current ?? previous) as SnapshotPilgrim, language);
      rows.push({
        category: 'room',
        label: language.translate('bookingAmendment.roomLabel', { name: subject }),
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

function diffExtras(
  before: AmendmentSnapshot,
  after: AmendmentSnapshot,
  language: EmailLanguage,
): AmendmentDiffRow[] {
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
        id && people.has(id)
          ? personName(people.get(id) as SnapshotPilgrim, language)
          : language.translate('bookingAmendment.unassigned');
      rows.push({
        category: 'extra',
        label: language.translate('bookingAmendment.extraLabel', {
          extra: names.get(code) ?? code,
          person: subject,
        }),
        was: describeQuantity(was),
        now: describeQuantity(now),
      });
    }
  }
  return rows;
}

function describeDiscount(booking: SnapshotBooking, language: EmailLanguage): string {
  const amount = toNumber(booking.discount_amount);
  if (amount <= 0) {
    return NOT_PRESENT;
  }
  return language.translate('bookingAmendment.discountValue', {
    amount: formatEuro(amount, language),
    withCode: booking.discount_code ? 'yes' : 'no',
    code: booking.discount_code ?? '',
  });
}

function diffDiscount(
  before: SnapshotBooking,
  after: SnapshotBooking,
  language: EmailLanguage,
): AmendmentDiffRow[] {
  const was = describeDiscount(before, language);
  const now = describeDiscount(after, language);
  const label = language.translate('bookingAmendment.discountLabel');
  return was === now ? [] : [{ category: 'discount', label, was, now }];
}

function diffFee(
  before: SnapshotBooking,
  after: SnapshotBooking,
  language: EmailLanguage,
): AmendmentDiffRow[] {
  const was = toNumber(before.amendment_fees_amount);
  const now = toNumber(after.amendment_fees_amount);
  if (was === now) {
    return [];
  }
  const label = language.translate('bookingAmendment.feeLabel');
  return [
    { category: 'fee', label, was: formatEuro(was, language), now: formatEuro(now, language) },
  ];
}

export function diffAmendmentSnapshots(
  before: AmendmentSnapshot,
  after: AmendmentSnapshot,
  language: EmailLanguage = DUTCH_EMAIL_LANGUAGE,
): AmendmentDiff {
  const oldBooking = before.booking ?? {};
  const newBooking = after.booking ?? {};
  const people = { before: mapById(before.pilgrims), after: mapById(after.pilgrims) };
  return {
    tripChange: diffTrip(oldBooking, newBooking, language),
    rows: [
      ...diffPersons(people, language),
      ...diffRooms(people, language),
      ...diffExtras(before, after, language),
      ...diffDiscount(oldBooking, newBooking, language),
      ...diffFee(oldBooking, newBooking, language),
    ],
    total: { from: toNumber(oldBooking.total_amount), to: toNumber(newBooking.total_amount) },
  };
}
