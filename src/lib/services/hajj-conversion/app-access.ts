import 'server-only';

import {
  getsStartMail,
  startAppAccessSafely,
  type StartedAppAccess,
} from '@/lib/services/app-access/start-app-access';

import type { HajjAccountOutcome } from './conversion-types';
import type { HajjAccountStep } from './person-account';

// Card #826: the travellers of a converted registration have no booking, so only the setting of the
// trip decides when they get into the app. One run for the whole registration, after the last account.

interface TravellerAccount {
  pilgrimId: string;
  account: HajjAccountStep;
}

function outcomeOf(pilgrimId: string, started: StartedAppAccess | null): HajjAccountOutcome {
  const status = started?.statuses.find((candidate) => candidate.pilgrimId === pilgrimId);
  if (!status) {
    return 'later';
  }
  if (getsStartMail(status)) {
    return started?.withoutAccountPages.has(pilgrimId) ? 'no_account_pages' : 'invited';
  }
  return status.status === 'no_access' ? 'later' : 'ready';
}

/** Never throws: the conversion stands, and the nightly job sends what is left. */
export async function startHajjAppAccess<Traveller extends TravellerAccount>(
  travellers: Traveller[],
  { organizationId, tripId }: { organizationId: string; tripId: string },
): Promise<(Omit<Traveller, 'account'> & { account: HajjAccountOutcome })[]> {
  const started = await startAppAccessSafely({
    organizationId,
    scope: { tripId },
    pilgrimIds: travellers.map(({ pilgrimId }) => pilgrimId),
  });
  return travellers.map((traveller) => ({
    ...traveller,
    account:
      traveller.account === 'own' ? outcomeOf(traveller.pilgrimId, started) : traveller.account,
  }));
}
