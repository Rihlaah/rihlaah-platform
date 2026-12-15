import { dutchText } from '@/lib/i18n/dutch-text';
import { joinNames } from '@/lib/i18n/format';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { BookingExtrasAssignmentRow } from '@/lib/repositories/booked-extras-repository';

export interface ExtrasSummaryRow {
  key: string;
  extraName: string;
  quantity: number;
  pilgrimName: string;
  isUnassigned: boolean;
}

export const UNASSIGNED_PILGRIM_LABEL = 'Nog toe te wijzen';
// Card #703: the Dutch default comes from the catalog; the screen passes its own language's label.
const UNKNOWN_PILGRIM_LABEL = dutchText('pilgrims.feedback')('unknownPilgrim');

/** The language of the rows: the label of a pilgrim without a name and the list separator. */
export interface ExtrasSummaryText {
  unknownPilgrim: string;
  locale: EnabledLocale;
}

const DUTCH_SUMMARY_TEXT: ExtrasSummaryText = {
  unknownPilgrim: UNKNOWN_PILGRIM_LABEL,
  locale: 'nl',
};

function collator(): Intl.Collator {
  return new Intl.Collator('nl', { sensitivity: 'base' });
}

interface PilgrimAssignment {
  pilgrimName: string;
  quantity: number;
}

function collectAssignments(
  extra: BookingExtrasAssignmentRow,
  pilgrimNames: Map<string, string>,
  unknownPilgrim: string,
): PilgrimAssignment[] {
  return extra.assignments
    .filter((entry) => entry.quantity > 0)
    .map((entry) => ({
      pilgrimName: pilgrimNames.get(entry.booking_pilgrim_id) ?? unknownPilgrim,
      quantity: entry.quantity,
    }))
    .sort((left, right) => collator().compare(left.pilgrimName, right.pilgrimName));
}

function formatPilgrimList(assignments: PilgrimAssignment[], locale: EnabledLocale): string {
  return joinNames(
    assignments.map(({ pilgrimName, quantity }) =>
      quantity > 1 ? `${pilgrimName} (×${quantity})` : pilgrimName,
    ),
    locale,
  );
}

function buildRowsForExtra(
  extra: BookingExtrasAssignmentRow,
  pilgrimNames: Map<string, string>,
  text: ExtrasSummaryText,
): ExtrasSummaryRow[] {
  const assignments = collectAssignments(extra, pilgrimNames, text.unknownPilgrim);
  const assignedTotal = assignments.reduce((total, entry) => total + entry.quantity, 0);
  const rows: ExtrasSummaryRow[] = [];
  if (assignments.length > 0) {
    rows.push({
      key: `${extra.extra_code}:assigned`,
      extraName: extra.extra_name,
      quantity: assignedTotal,
      pilgrimName: formatPilgrimList(assignments, text.locale),
      isUnassigned: false,
    });
  }
  const unassigned = extra.booked_quantity - assignedTotal;
  if (unassigned > 0) {
    rows.push({
      key: `${extra.extra_code}:unassigned`,
      extraName: extra.extra_name,
      quantity: unassigned,
      pilgrimName: UNASSIGNED_PILGRIM_LABEL,
      isUnassigned: true,
    });
  }
  return rows;
}

/** One row per extra listing its pilgrims, plus one per extra that still has unassigned units. */
export function buildExtrasSummaryRows(
  extras: BookingExtrasAssignmentRow[],
  pilgrims: { id: string; name: string }[],
  text: ExtrasSummaryText = DUTCH_SUMMARY_TEXT,
): ExtrasSummaryRow[] {
  const pilgrimNames = new Map(pilgrims.map((pilgrim) => [pilgrim.id, pilgrim.name]));
  return [...extras]
    .sort((left, right) => collator().compare(left.extra_name, right.extra_name))
    .flatMap((extra) => buildRowsForExtra(extra, pilgrimNames, text));
}
