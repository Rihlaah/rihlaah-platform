/**
 * Pure logic for card #613: the organiser's pilgrim list shows which extras
 * each pilgrim has, and can be filtered on one extra. Rows come from the
 * backend RPCs `get_trip_pilgrim_extras` and `get_trip_extras_summary`
 * (cancelled bookings are already excluded server-side).
 */

export interface TripPilgrimExtraRow {
  booking_id: string;
  booking_pilgrim_id: string;
  pilgrim_id: string | null;
  first_name: string | null;
  last_name: string | null;
  extra_code: string;
  extra_name: string;
  quantity: number;
  show_in_guide_pilgrim_list: boolean;
}

export interface TripExtrasSummaryRow {
  extra_code: string;
  extra_name: string;
  pilgrim_count: number;
  total_quantity: number;
  show_in_guide_pilgrim_list: boolean;
}

export interface PilgrimExtra {
  extraCode: string;
  extraName: string;
  quantity: number;
}

export interface ExtraFilterOption {
  value: string;
  label: string;
}

export type PilgrimExtrasIndex = Map<string, PilgrimExtra[]>;

/** Groups rows per pilgrim (`pilgrims.id`); a pilgrim's repeated extra is summed. */
export function indexExtrasByPilgrim(rows: TripPilgrimExtraRow[]): PilgrimExtrasIndex {
  const index: PilgrimExtrasIndex = new Map();
  for (const row of rows) {
    if (!row.pilgrim_id) {
      continue;
    }
    const extras = index.get(row.pilgrim_id) ?? [];
    const existing = extras.find((extra) => extra.extraCode === row.extra_code);
    if (existing) {
      existing.quantity += row.quantity;
    } else {
      extras.push({
        extraCode: row.extra_code,
        extraName: row.extra_name,
        quantity: row.quantity,
      });
    }
    index.set(row.pilgrim_id, extras);
  }
  return index;
}

/** "Diner ×1, Extra bagage ×3" */
export function formatPilgrimExtras(extras: PilgrimExtra[]): string {
  return extras.map((extra) => `${extra.extraName} ×${extra.quantity}`).join(', ');
}

/** The small count in the column: the number of different extras. */
export function countPilgrimExtras(extras: PilgrimExtra[] | undefined): number {
  return extras?.length ?? 0;
}

export function buildExtraFilterOptions(summary: TripExtrasSummaryRow[]): ExtraFilterOption[] {
  return [...summary]
    .sort((first, second) => first.extra_name.localeCompare(second.extra_name, 'nl'))
    .map((row) => ({
      value: row.extra_code,
      label: `${row.extra_name} (${row.pilgrim_count})`,
    }));
}

/** No selected extra keeps everyone; otherwise only pilgrims holding that extra. */
export function pilgrimHasExtra(
  extrasIndex: PilgrimExtrasIndex,
  pilgrimId: string,
  extraCode: string | null,
): boolean {
  if (!extraCode) {
    return true;
  }
  return (extrasIndex.get(pilgrimId) ?? []).some((extra) => extra.extraCode === extraCode);
}
