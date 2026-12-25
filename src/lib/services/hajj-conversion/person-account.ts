import 'server-only';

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
// The conversion itself never touches logins. A traveller without an e-mail address (a dependent)
// gets none, and never that of the main applicant.

export interface HajjAccountContext {
  organizationId: string;
  /** The organiser, for the login function. */
  actorAuthUserId: string;
  trip: HajjConversionTripRpc;
}

interface Traveller {
  pilgrimId: string;
  pilgrim: ConversionPilgrim;
}

/** The login of the pilgrim; null for a pilgrim without login and without e-mail address. */
async function ensureLogin(
  { pilgrimId, pilgrim }: Traveller,
  { organizationId, actorAuthUserId }: HajjAccountContext,
): Promise<string | null> {
  const { email, auth_user_id: existing } = pilgrim;
  if (existing || !email) {
    return existing;
  }
  const { authUserId } = await provisionAccount({
    email,
    organizationId,
    role: 'pilgrim',
    actorAuthUserId,
  });
  await ensurePublicUser({
    authUserId,
    email,
    organizationId,
    firstName: pilgrim.first_name ?? '',
    lastName: pilgrim.last_name ?? '',
  });
  await linkPilgrimLogin({ pilgrimId, organizationId, authUserId });
  return authUserId;
}

async function invite(
  userId: string,
  { pilgrim }: Traveller,
  { organizationId, trip }: HajjAccountContext,
): Promise<HajjAccountOutcome> {
  const link = await issueActivationLink(userId);
  if (link.kind === 'already_activated') {
    return 'ready';
  }
  if (link.kind !== 'issued') {
    return 'failed';
  }
  const { branding } = await getOrganizationBranding(organizationId);
  const { success } = await sendBrandedActivationEmail(
    buildPilgrimActivationEmailPayload({
      email: pilgrim.email ?? '',
      firstName: pilgrim.first_name,
      tripName: trip.name,
      tripStartDate: trip.start_date,
      tripEndDate: trip.end_date,
      activationLink: link.link,
      organizationId,
      branding,
    }),
  );
  return success ? 'invited' : 'failed';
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
  const traveller = { pilgrimId, pilgrim };
  if (!(await ensureLogin(traveller, context))) {
    return 'no_email';
  }
  const user = await findPilgrimUserRecord({ pilgrimId, organizationId });
  if (!user) {
    return 'failed';
  }
  await updatePilgrimStatus(user.id, organizationId);
  if (!pilgrim.email) {
    return 'no_email';
  }
  // Outside the access window the cron activates and invites later.
  if (!(await checkUserIsActive(user.id))) {
    return 'later';
  }
  return invite(user.id, traveller, context);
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
    return 'failed';
  }
}
