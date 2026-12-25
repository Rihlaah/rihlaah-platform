import 'server-only';

import {
  fetchHajjRegistrationExtras,
  listHajjRegistrationRows,
} from '@/lib/repositories/hajj-dashboard-repository';
import { mergeSeasonContent } from '@/lib/services/hajj/resolve-season-content';
import { openHajjSeasonReader } from '@/lib/services/hajj-dashboard/hajj-dashboard-service';

import { buildHajjRegistrationsCsv, type CsvCustomAnswers } from './hajj-registrations-csv';

import type { Translate } from '@/lib/i18n/translate';
import type { HajjListRpcRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-rows';
import type { HajjListFilter } from '@/lib/services/hajj-dashboard/list-filters';
import type { SupabaseClient } from '@supabase/supabase-js';

// Card #683: the CSV export of one season's Hajj registrations. The checks (sign-in, module on, the
// season is the organisation's) are the dashboard's own; the rows are read as the signed-in user.

export const HAJJ_EXPORT_MAX_ROWS = 5000;
const RPC_PAGE_SIZE = 200;
const DATE_ZONE = 'Europe/Amsterdam';

export class HajjExportTooLargeError extends Error {
  constructor(total: number) {
    super(`Hajj export: ${total} registrations is above the ${HAJJ_EXPORT_MAX_ROWS} ceiling`);
    this.name = 'HajjExportTooLargeError';
  }
}

export interface HajjExportRequest extends Partial<HajjListFilter> {
  authHeader: string | null;
  organizationId?: string | null;
  seasonSlug: string | null;
  search: string;
  /** Injected so the file name is testable. */
  now: Date;
  /** The `hajj.csv` translator of the request; Dutch without one. */
  translate?: Translate;
}

export interface HajjExportResult {
  csv: string;
  filename: string;
}

function totalOf(rows: HajjListRpcRow[]): number {
  return Number(rows[0]?.total_count ?? 0);
}

interface ExportFilter extends HajjListFilter {
  seasonId: string;
  search: string;
}

async function readAllRows(
  client: SupabaseClient,
  filter: ExportFilter,
): Promise<HajjListRpcRow[]> {
  const collected: HajjListRpcRow[] = [];
  let total = 1;
  while (collected.length < total) {
    const page = await listHajjRegistrationRows(client, {
      ...filter,
      limit: RPC_PAGE_SIZE,
      offset: collected.length,
    });
    if (page.length === 0) {
      break;
    }
    total = totalOf(page);
    if (total > HAJJ_EXPORT_MAX_ROWS) {
      throw new HajjExportTooLargeError(total);
    }
    collected.push(...page);
  }
  return collected;
}

function amsterdamDay(moment: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: DATE_ZONE }).format(moment);
}

/** The organiser's own questions and the stored answers; undefined when the season has none. */
async function customAnswersOfSeason(
  client: SupabaseClient,
  season: { id: string; content?: unknown },
): Promise<CsvCustomAnswers | undefined> {
  const { customQuestions: questions } = mergeSeasonContent(season.content);
  if (questions.length === 0) {
    return undefined;
  }
  return { questions, extrasById: await fetchHajjRegistrationExtras(client, season.id) };
}

export async function exportHajjRegistrations(
  request: HajjExportRequest,
): Promise<HajjExportResult> {
  const { client, season } = await openHajjSeasonReader(request);
  const rows = await readAllRows(client, {
    seasonId: season.id,
    search: request.search.trim(),
    status: request.status ?? null,
    packageReported: request.packageReported ?? null,
    detailsState: request.detailsState ?? null,
  });
  const custom = await customAnswersOfSeason(client, season);
  return {
    csv: buildHajjRegistrationsCsv(rows, request.translate, custom),
    filename: `hadj-aanmeldingen-${season.slug}-${amsterdamDay(request.now)}.csv`,
  };
}
