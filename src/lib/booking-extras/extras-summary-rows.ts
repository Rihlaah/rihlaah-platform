import type { BookingExtrasAssignmentRow } from '@/lib/repositories/booked-extras-repository';

export interface ExtrasSummaryRow {
  key: string;
  extraName: string;
  quantity: number;
  pilgrimName: string;
  isUnassigned: boolean;
}

export const UNASSIGNED_PILGRIM_LABEL = 'Nog toe te wijzen';
const UNKNOWN_PILGRIM_LABEL = 'Onbekend';

function collator(): Intl.Collator {
  return new Intl.Collator('nl', { sensitivity: 'base' });
}

function buildRowsForExtra(
  extra: BookingExtrasAssignmentRow,
  pilgrimNames: Map<string, string>,
): ExtrasSummaryRow[] {
  const assignedRows = extra.assignments
    .filter((entry) => entry.quantity > 0)
    .map((entry) => ({
      key: `${extra.extra_code}:${entry.booking_pilgrim_id}`,
      extraName: extra.extra_name,
      quantity: entry.quantity,
      pilgrimName: pilgrimNames.get(entry.booking_pilgrim_id) ?? UNKNOWN_PILGRIM_LABEL,
      isUnassigned: false,
    }))
    .sort((left, right) => collator().compare(left.pilgrimName, right.pilgrimName));
  const assignedTotal = assignedRows.reduce((total, row) => total + row.quantity, 0);
  const unassigned = extra.booked_quantity - assignedTotal;
  if (unassigned <= 0) {
    return assignedRows;
  }
  return [
    ...assignedRows,
    {
      key: `${extra.extra_code}:unassigned`,
      extraName: extra.extra_name,
      quantity: unassigned,
      pilgrimName: UNASSIGNED_PILGRIM_LABEL,
      isUnassigned: true,
    },
  ];
}

/** One row per (extra, pilgrim) assignment, plus one per extra that still has unassigned units. */
export function buildExtrasSummaryRows(
  extras: BookingExtrasAssignmentRow[],
  pilgrims: { id: string; name: string }[],
): ExtrasSummaryRow[] {
  const pilgrimNames = new Map(pilgrims.map((pilgrim) => [pilgrim.id, pilgrim.name]));
  return [...extras]
    .sort((left, right) => collator().compare(left.extra_name, right.extra_name))
    .flatMap((extra) => buildRowsForExtra(extra, pilgrimNames));
}
