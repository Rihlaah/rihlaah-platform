import {
  buildActivationLink,
  generateRawActivationToken,
  hashActivationToken,
} from '@/lib/activation/activation-token';
import {
  type ActivationSubject,
  findActivationSubjectByAuthUser,
  findActivationSubjectById,
  hasAuthUserSignedIn,
  hasUsedActivationToken,
  storeActivationTokenHash,
} from '@/lib/repositories/account-activation-repository';

// Activation links for the platform's own activation mails (card #618).
//
// Before #618 every platform activation mail carried a Supabase recovery link
// (/auth/v1/verify?type=recovery), which expires in an hour and is used up by
// mail-client link scanners. The platform now issues the same 14-day,
// single-use token as the backend (card #616) and links to /activeren, where
// the token is only consumed when the form is submitted.
//
// "Activated" is the backend's rule (activation-target.ts): users.last_login
// set, OR the auth user ever signed in, OR one of the auth user's tokens was
// used. One person in several organizations has one auth user and one
// password, so the last two are checked per auth user. Activated accounts get
// no new link: their mail would otherwise hand out a password-setting link.

export type ActivationLinkResult =
  | { kind: 'issued'; link: string; expiresAt: string }
  | { kind: 'already_activated' }
  | { kind: 'not_found' };

function resolveSiteUrl(): string {
  return process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
}

export async function isSubjectActivated(subject: ActivationSubject): Promise<boolean> {
  if (subject.last_login) {
    return true;
  }
  if (!subject.auth_user_id) {
    return false;
  }
  if (await hasAuthUserSignedIn(subject.auth_user_id)) {
    return true;
  }
  return hasUsedActivationToken(subject.auth_user_id);
}

async function issueForSubject(subject: ActivationSubject | null): Promise<ActivationLinkResult> {
  if (!subject) {
    return { kind: 'not_found' };
  }
  if (await isSubjectActivated(subject)) {
    return { kind: 'already_activated' };
  }
  const rawToken = generateRawActivationToken();
  const { expiresAt } = await storeActivationTokenHash(subject.id, hashActivationToken(rawToken));
  return { kind: 'issued', link: buildActivationLink(resolveSiteUrl(), rawToken), expiresAt };
}

/** A fresh /activeren link for one users row (revokes its open link). Throws on DB errors. */
export async function issueActivationLink(userId: string): Promise<ActivationLinkResult> {
  return issueForSubject(await findActivationSubjectById(userId));
}

/** Same, for the users row of an auth user in one organization. */
export async function issueActivationLinkForAuthUser(
  authUserId: string,
  organizationId: string,
): Promise<ActivationLinkResult> {
  return issueForSubject(await findActivationSubjectByAuthUser(authUserId, organizationId));
}

/** { activated } for a users row of this organization; null when it is not one. */
export async function findOrganizationActivationStatus(
  userId: string,
  organizationId: string,
): Promise<{ activated: boolean } | null> {
  const subject = await findActivationSubjectById(userId);
  if (!subject || subject.organization_id !== organizationId) {
    return null;
  }
  return { activated: await isSubjectActivated(subject) };
}
