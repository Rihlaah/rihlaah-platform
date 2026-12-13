import 'server-only';

import {
  findHajjDraft,
  insertHajjDraft,
  isHajjDraftUsed,
} from '@/lib/repositories/hajj-registration-repository';

import { createDraftToken, draftExpiryFrom, matchesDraftToken } from './draft-token';

// Card #683: a registration draft holds the uploads of one registration form session. It is valid 24 hours;
// the RPC does not check that, so both the upload and the submit route verify it here.

export interface CreatedHajjDraft {
  draft_id: string;
  draft_token: string;
}

export async function createHajjDraft(
  seasonId: string,
  now: Date = new Date(),
): Promise<CreatedHajjDraft | null> {
  const { token, tokenHash } = createDraftToken();
  const draftId = await insertHajjDraft({ seasonId, tokenHash, expiresAt: draftExpiryFrom(now) });
  return draftId ? { draft_id: draftId, draft_token: token } : null;
}

/**
 * True only for a draft of this season, with this token, not expired and not yet used by a
 * registration. Every failure looks the same to the caller.
 */
export async function isUsableHajjDraft(input: {
  seasonId: string;
  draftId: string;
  token: string;
  now?: Date;
}): Promise<boolean> {
  const draft = await findHajjDraft(input.draftId);
  if (
    !draft ||
    draft.season_id !== input.seasonId ||
    !matchesDraftToken(input.token, draft.token_hash)
  ) {
    return false;
  }
  const now = input.now ?? new Date();
  if (new Date(draft.expires_at).getTime() <= now.getTime()) {
    return false;
  }
  return !(await isHajjDraftUsed(input.draftId));
}
