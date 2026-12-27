import 'server-only';

import { sendAlert } from '@/lib/monitoring/alert';
import {
  deleteHajjDraftDocuments,
  deleteHajjSeasonRows,
} from '@/lib/repositories/hajj-season-delete-repository';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

import { HajjSeasonStateError } from './hajj-season-errors';
import { openWritableSeason, type SeasonRequest } from './hajj-season-service';

// Card #764: an organiser deletes a season that is not published, with all its registrations. It
// cannot be undone. The rows go first and in one transaction; the uploaded documents after that.

const DRAFTS_AT_A_TIME = 10;

function refusalOf(errorMessage: string): Error {
  switch (errorMessage) {
    case 'SEASON_PUBLISHED':
      return new HajjSeasonStateError();
    case 'SEASON_NOT_FOUND':
      return new OrganizerNotFoundError('Not found');
    default:
      return new Error(`Deleting a Hajj season failed: ${errorMessage}`);
  }
}

/** The drafts whose documents may still be there. */
async function deleteDocuments(draftIds: string[]): Promise<string[]> {
  const left: string[] = [];
  for (let start = 0; start < draftIds.length; start += DRAFTS_AT_A_TIME) {
    const batch = draftIds.slice(start, start + DRAFTS_AT_A_TIME);
    const results = await Promise.allSettled(batch.map(deleteHajjDraftDocuments));
    left.push(...batch.filter((_, index) => results[index].status === 'rejected'));
  }
  return left;
}

/** Passports must not stay behind unseen: no row points at them any more. */
async function reportLeftDocuments(organizationId: string, draftIds: string[]): Promise<void> {
  if (draftIds.length) {
    await sendAlert({
      severity: 'P2',
      eventKey: 'hajj.season-delete.documents-left',
      title: 'Documents of a deleted Hajj season were not removed from storage',
      message: `Folders in pilgrim-documents/drafts/hajj: ${draftIds.join(', ')}`,
      organizationId,
    });
  }
}

export async function deleteHajjSeason(request: SeasonRequest): Promise<void> {
  const { opened, row } = await openWritableSeason(request);
  if (row.status === 'published') {
    throw new HajjSeasonStateError();
  }
  const { organizationId } = opened;
  const result = await deleteHajjSeasonRows({ organizationId, seasonId: row.id });
  if (!result.ok) {
    throw refusalOf(result.errorMessage);
  }
  await reportLeftDocuments(organizationId, await deleteDocuments(result.draftIds));
}
