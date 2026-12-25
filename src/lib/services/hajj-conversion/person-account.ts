import 'server-only';

import { isAppDisabled } from '@/lib/auth/app-disabled';
import { provisionAccount } from '@/lib/auth/provision-account';
import { sendBrandedActivationEmail } from '@/lib/email/account-activation';
import {
  type ConversionPilgrim,
  fetchConversionPilgrim,
  linkPilgrimLogin,
} from '@/lib/repositories/hajj-conversion-store-repository';
import { issueActivationLink } from '@/lib/services/auth/account-activation-service';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import {
  buildPilgrimActivationEmailPayload,
  checkUserIsActive,
  ensurePublicUser,
  findPilgrimUserRecord,
  updatePilgrimStatus,
} from '@/lib/services/pilgrim/pilgrim-account-service';

import type { HajjAccountOutcome, HajjConversionTripRpc } from './conversion-types';

// Card #772: the account of one converted traveller, with the steps of adding a pilgrim to a trip.
// The conversion itself never touches logins. A traveller with an e-mail address gets a login of
// their own; one without is linked to the main applicant's, as a dependent in the booking flow, and
// never gets the main applicant's address.

export interface HajjAccountContext {
  organizationId: string;
  /** The organiser, for the login function. */
  actorAuthUserId: string;
  trip: HajjConversionTripRpc;
  /** The login a traveller without an e-mail address is linked to; null for the main applicant. */
  mainAuthUserId: string | null;
}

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

async function invite(
  userId: string,
  { pilgrim, email }: TravellerWithEmail,
  { organizationId, trip }: HajjAccountContext,
): Promise<HajjAccountOutcome> {
  const link = await issueActivationLink(userId);
  if (link.kind === 'already_activated') {
    return 'ready';
  }
  if (link.kind !== 'issued') {
    return link.kind === 'account_pages_missing' ? 'no_account_pages' : 'failed';
  }
  const { branding } = await getOrganizationBranding(organizationId);
  const { success } = await sendBrandedActivationEmail(
    buildPilgrimActivationEmailPayload({
      email,
      firstName: pilgrim.first_name,
      tripName: trip.name,
      tripStartDate: trip.start_date,
      tripEndDate: trip.end_date,
      activationLink: link.link,
      app: link.app,
      platformLogin: link.platformLogin,
      organizationId,
      branding,
    }),
  );
  return success ? 'invited' : 'failed';
}

async function activateOwnAccount(
  traveller: TravellerWithEmail,
  context: HajjAccountContext,
): Promise<HajjAccountOutcome> {
  const { organizationId } = context;
  await ensureLogin(traveller, context);
  const user = await findPilgrimUserRecord({ pilgrimId: traveller.pilgrimId, organizationId });
  if (!user) {
    return 'failed';
  }
  await updatePilgrimStatus(user.id, organizationId);
  // Outside the access window the cron activates and invites later.
  if (!(await checkUserIsActive(user.id))) {
    return 'later';
  }
  return invite(user.id, traveller, context);
}

/**
 * The booking flow's dependant rule: no users row and no activation mail of their own. A login the
 * pilgrim has already stays.
 */
async function signInAsMainApplicant(
  { pilgrimId, pilgrim }: Traveller,
  { organizationId, mainAuthUserId }: HajjAccountContext,
): Promise<HajjAccountOutcome> {
  const authUserId = pilgrim.auth_user_id ?? mainAuthUserId;
  if (!authUserId) {
    return 'no_email';
  }
  if (!pilgrim.auth_user_id) {
    await linkPilgrimLogin({ pilgrimId, organizationId, authUserId });
  }
  // The status is that of the users row behind the login, which the trip's access window decides.
  const user = await findPilgrimUserRecord({ pilgrimId, organizationId });
  if (user) {
    await updatePilgrimStatus(user.id, organizationId);
  }
  return authUserId === mainAuthUserId ? 'linked' : 'ready';
}

async function activate(
  pilgrimId: string,
  context: HajjAccountContext,
): Promise<HajjAccountOutcome> {
  const { organizationId } = context;
  const pilgrim = await fetchConversionPilgrim({ pilgrimId, organizationId });
  if (!pilgrim) {
    return 'failed';
  }
  const { email } = pilgrim;
  if (!email) {
    return signInAsMainApplicant({ pilgrimId, pilgrim }, context);
  }
  return activateOwnAccount({ pilgrimId, pilgrim, email }, context);
}

/** Never throws: the conversion stands, whatever happens to the account. */
export async function activateHajjAccount(
  pilgrimId: string,
  context: HajjAccountContext,
): Promise<HajjAccountOutcome> {
  try {
    return await activate(pilgrimId, context);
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
