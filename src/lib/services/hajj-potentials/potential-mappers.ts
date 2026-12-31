import 'server-only';

import { mergeSeasonContent } from '@/lib/services/hajj/resolve-season-content';
import { seasonDisplayLabel } from '@/lib/services/hajj/season-display-label';
import { normalizeHajjFeatures } from '@/lib/types/hajj-season-features';

import { completenessOf, potentialNameOf } from './potential-fields';
import {
  HAJJ_POTENTIAL_TABS,
  type HajjPotentialComment,
  type HajjPotentialCounts,
  type HajjPotentialListRow,
  type HajjPotentialSeason,
  parsePotentialStatus,
} from './potential-types';

import type {
  HajjPotentialCommentRow,
  HajjPotentialListRpcRow,
  HajjPotentialSeasonRow,
} from '@/lib/repositories/hajj-potential-repository';

// Card #860: database row -> what the browser may see.

export function toPotentialSeason(row: HajjPotentialSeasonRow): HajjPotentialSeason {
  return {
    id: row.id,
    slug: row.slug,
    name: seasonDisplayLabel(row.label, row.expected_start_date),
    maxPersons: row.max_persons,
    features: normalizeHajjFeatures(row.features),
    customQuestions: mergeSeasonContent(row.content).customQuestions,
  };
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function toPotentialListRow(
  row: HajjPotentialListRpcRow,
  season: HajjPotentialSeason,
): HajjPotentialListRow {
  const fields = row.fields ?? {};
  return {
    id: row.potential_id,
    status: parsePotentialStatus(row.status) ?? 'new',
    name: potentialNameOf(fields),
    email: textOf(fields.email),
    phone: textOf(fields.phone),
    ...completenessOf(fields, season),
    hasPhoto: row.has_photo,
    hasPassportCopy: row.has_passport_copy,
    commentCount: Number(row.comment_count),
    createdAt: row.created_at,
    lastActivityAt: row.last_activity_at,
  };
}

/** `all` is the sum of the statuses. */
export function toPotentialCounts(
  rows: { status: string; total: number | string }[],
): HajjPotentialCounts {
  const counts = Object.fromEntries(
    HAJJ_POTENTIAL_TABS.map((tab) => [tab, 0]),
  ) as HajjPotentialCounts;
  for (const row of rows) {
    const status = parsePotentialStatus(row.status);
    if (status) {
      counts[status] = Number(row.total);
      counts.all += Number(row.total);
    }
  }
  return counts;
}

export function toPotentialComment(row: HajjPotentialCommentRow): HajjPotentialComment {
  return {
    id: row.id,
    authorName: row.author_name ?? '',
    body: row.body,
    createdAt: row.created_at,
  };
}
