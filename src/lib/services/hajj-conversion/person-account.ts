import 'server-only';

import { isAppDisabled } from '@/lib/auth/app-disabled';
import { provisionAccount } from '@/lib/auth/provision-account';
import {
  type ConversionPilgrim,
  fetchConversionPilgrim,
  linkPilgrimLogin,
} from '@/lib/repositories/hajj-conversion-store-repository';
import { ensurePublicUser } from '@/lib/services/pilgrim/pilgrim-account-service';

import type { HajjAccountOutcome } from './conversion-types';

// Card #772: the account of one converted traveller, with the steps of adding a pilgrim to a trip.
// The conversion itself never touches logins. A traveller with an e-mail address gets a login of
// their own; one without is linked to the main applicant's, as a dependent in the booking flow, and
// never gets the main applicant's address. Access and start mail follow in app-access.ts.

export interface HajjAccountContext {
  organizationId: string;
  /** The organiser, for the login function. */
  actorAuthUserId: string;
  /** The login a traveller without an e-mail address is linked to; null for the main applicant. */
  mainAuthUserId: string | null;
}

/** `own`: the traveller has an account of their own; app-access.ts says what happens to it. */
export type HajjAccountStep = HajjAccountOutcome | 'own';

interface Traveller {
  pilgrimId: string;
  pilgrim: ConversionPilgrim;
}

interface TravellerWithEmail extends Traveller {
  email: string;
}

async function ensureLogin(
  { pilgrimId, pilgrim, email }: TravellerWithEmail,
  { organizationId, actorAuthUserId }: HajjAccountContext,
): Promise<void> {
  if (pilgrim.auth_user_id) {
    return;
  }
  const { authUserId, appId } = await provisionAccount({
    email,
    organizationId,
    role: 'pilgrim',
    actorAuthUserId,
  });
  await ensurePublicUser({
    login: { authUserId, appId },
    email,
    organizationId,
    firstName: pilgrim.first_name ?? '',
    lastName: pilgrim.last_name ?? '',
  });
  await linkPilgrimLogin({ pilgrimId, organizationId, authUserId });
}

async function makeOwnAccount(
  traveller: TravellerWithEmail,
  context: HajjAccountContext,
): Promise<HajjAccountStep> {
  await ensureLogin(traveller, context);
  return 'own';
}

/**
 * The booking flow's dependant rule: no users row and no activation mail of their own. A login the
 * pilgrim has already stays.
 */
async function signInAsMainApplicant(
  { pilgrimId, pilgrim }: Traveller,
  { organizationId, mainAuthUserId }: HajjAccountContext,
): Promise<HajjAccountStep> {
  const authUserId = pilgrim.auth_user_id ?? mainAuthUserId;
  if (!authUserId) {
    return 'no_email';
  }
  if (!pilgrim.auth_user_id) {
    await linkPilgrimLogin({ pilgrimId, organizationId, authUserId });
  }
  return authUserId === mainAuthUserId ? 'linked' : 'ready';
}

async function makeAccount(
  pilgrimId: string,
  context: HajjAccountContext,
): Promise<HajjAccountStep> {
  const { organizationId } = context;
  const pilgrim = await fetchConversionPilgrim({ pilgrimId, organizationId });
  if (!pilgrim) {
    return 'failed';
  }
  const { email } = pilgrim;
  if (!email) {
    return signInAsMainApplicant({ pilgrimId, pilgrim }, context);
  }
  return makeOwnAccount({ pilgrimId, pilgrim, email }, context);
}

/** Never throws: the conversion stands, whatever happens to the account. */
export async function makeHajjAccount(
  pilgrimId: string,
  context: HajjAccountContext,
): Promise<HajjAccountStep> {
  try {
    return await makeAccount(pilgrimId, context);
  } catch (error: unknown) {
    console.error(`[hajj-conversion] account of pilgrim ${pilgrimId} failed`, error);
    return isAppDisabled(error) ? 'app_disabled' : 'failed';
  }
}

/** Never throws: without it, travellers without an e-mail address are reported as not linked. */
export async function readHajjLogin(
  pilgrimId: string,
  organizationId: string,
): Promise<string | null> {
  try {
    const pilgrim = await fetchConversionPilgrim({ pilgrimId, organizationId });
    return pilgrim?.auth_user_id ?? null;
  } catch (error: unknown) {
    console.error(`[hajj-conversion] reading the login of pilgrim ${pilgrimId} failed`, error);
    return null;
  }
}
