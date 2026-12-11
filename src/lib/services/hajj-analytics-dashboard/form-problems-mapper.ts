import { eventsOfType } from './summary-lookups';

import type {
  HajjAnalyticsEventRow,
  HajjAnalyticsSummary,
  HajjFormProblemRow,
  HajjFormProblemsView,
} from './analytics-types';

// Card #687: why a registration was refused. The field names are those of the registration form
// (snake_case in the schema, camelCase in the form state); an unknown key shows as it is.

const FIELD_LABELS: Record<string, string> = {
  first_name: 'Voornaam',
  last_name: 'Achternaam',
  gender: 'Geslacht',
  email: 'E-mailadres',
  phone: 'Telefoonnummer',
  passport_number: 'Paspoortnummer',
  companion_count: 'Aantal medereizigers',
  consent: 'Toestemming',
  passport_path: 'Paspoortkopie',
  photo_path: 'Pasfoto',
  passport: 'Paspoortkopie',
  photo: 'Pasfoto',
  duplicate: 'Al eerder aangemeld',
  draft_expired: 'Sessie verlopen',
  server: 'Technische fout',
};

function toSnakeCase(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}

export function formProblemLabel(target: string | null): string {
  if (!target) {
    return 'Onbekend';
  }
  return FIELD_LABELS[toSnakeCase(target)] ?? target;
}

function toRow(row: HajjAnalyticsEventRow): HajjFormProblemRow {
  return { label: formProblemLabel(row.target), visitors: row.visitors, count: row.count };
}

export function toFormProblems(summary: HajjAnalyticsSummary): HajjFormProblemsView {
  const rows = eventsOfType(summary.events, 'submit_error')
    .map(toRow)
    .sort(
      (first, second) =>
        second.count - first.count || first.label.localeCompare(second.label, 'nl'),
    );
  return {
    attempts: eventsOfType(summary.events, 'submit_attempt').reduce(
      (sum, row) => sum + row.count,
      0,
    ),
    errorCount: rows.reduce((sum, row) => sum + row.count, 0),
    rows,
  };
}
