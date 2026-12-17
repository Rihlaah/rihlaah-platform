import 'server-only';

import { findHajjDraft } from '@/lib/repositories/hajj-registration-repository';
import { isUuid } from '@/lib/utils/uuid';

// Card #756: a draft id a site sends is only usable inside the season of the path (and so the
// organization of the key). Anything else reads as unknown (404), before the token is checked.

export async function isDraftOfSeason(input: {
  draftId: unknown;
  seasonId: string;
}): Promise<boolean> {
  if (typeof input.draftId !== 'string' || !isUuid(input.draftId)) {
    return false;
  }
  const draft = await findHajjDraft(input.draftId);
  return draft?.season_id === input.seasonId;
}

/** The draft_id of a registration body, when it sends one. */
export function draftIdOfBody(body: unknown): unknown {
  if (!body || typeof body !== 'object') {
    return undefined;
  }
  return (body as { draft_id?: unknown }).draft_id ?? undefined;
}
