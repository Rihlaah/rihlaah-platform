import 'server-only';

import { linkHajjPotential } from '@/lib/repositories/hajj-potential-capture-repository';
import { hashDraftToken } from '@/lib/services/hajj-registration/draft-token';
import { potentialTokenOf } from '@/lib/validations/hajj-potential-capture.schema';

// Card #860: a sent registration takes its potential out of the list. The link also refuses a save
// that arrives late, so it is made when no potential was stored yet too.

interface LinkInput {
  seasonId: string;
  /** The registration request; names the potential in `potential_token`. */
  body: unknown;
  registrationId: string;
}

/** Tries twice and never fails: the registration is stored whatever happens here. */
export async function linkPotentialQuietly(input: LinkInput): Promise<void> {
  const token = potentialTokenOf(input.body);
  if (!token) {
    return;
  }
  const key = { seasonId: input.seasonId, tokenHash: hashDraftToken(token) };
  const link = () => linkHajjPotential(key, input.registrationId);
  try {
    await link().catch(link);
  } catch (error) {
    console.error('[hajj-potential] link to the registration failed', {
      registrationId: input.registrationId,
      reason: error instanceof Error ? error.message : 'unknown',
    });
  }
}
