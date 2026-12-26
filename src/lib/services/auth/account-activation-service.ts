import {
  buildActivationLink,
  buildAppActivationLink,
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
import { findAppOfLogin } from '@/lib/repositories/login-app-repository';
import { isPlatformLogin } from '@/lib/repositories/platform-login-repository';

import type { AppOfLogin } from '@/lib/types/app-of-login';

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
//
// Card #819: the link opens the account pages of the app of the LOGIN. A Rihlaah login keeps the
// platform's /activeren; a login of an app without account pages gets no token and no link.

export type ActivationLinkResult =
  // `app`: only for a login of another app than Rihlaah; the mail takes its name and stores.
  // `platformLogin`: an organizer or marketer, to be mailed by Rihlaah.
  | { kind: 'issued'; link: string; expiresAt: string; app?: AppOfLogin; platformLogin?: true }
  | { kind: 'already_activated' }
  | { kind: 'account_pages_missing'; appId: string }
  | { kind: 'not_found' };

const RIHLAAH_APP_ID = 'rihlaah';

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

interface LinkTarget {
  base: string | null;
  app?: AppOfLogin;
  platformLogin?: true;
}

async function linkTargetOf(subject: ActivationSubject): Promise<LinkTarget> {
  if ((subject.login_app_id ?? RIHLAAH_APP_ID) === RIHLAAH_APP_ID) {
    const platform = subject.auth_user_id && (await isPlatformLogin(subject.auth_user_id));
    return { base: resolveSiteUrl(), ...(platform ? { platformLogin: true } : {}) };
  }
  const app = await findAppOfLogin(subject.auth_user_id ?? '');
  return app ? { base: app.accountPagesUrl, app } : { base: resolveSiteUrl() };
}

/** The one trace of a mail that is not sent: the app, no address and no login. */
function accountPagesMissing(appId: string): ActivationLinkResult {
  console.warn('account_pages_missing', { app_id: appId });
  return { kind: 'account_pages_missing', appId };
}

async function issueForSubject(subject: ActivationSubject | null): Promise<ActivationLinkResult> {
  if (!subject) {
    return { kind: 'not_found' };
  }
  if (await isSubjectActivated(subject)) {
    return { kind: 'already_activated' };
  }
  const { base, app, platformLogin } = await linkTargetOf(subject);
  if (!base) {
    return accountPagesMissing(app?.appId ?? '');
  }
  const rawToken = generateRawActivationToken();
  const { expiresAt } = await storeActivationTokenHash(subject.id, hashActivationToken(rawToken));
  const link = app ? buildAppActivationLink(base, rawToken) : buildActivationLink(base, rawToken);
  return {
    kind: 'issued',
    link,
    expiresAt,
    ...(app ? { app } : {}),
    ...(platformLogin ? { platformLogin } : {}),
  };
}

/** A fresh /activeren link for one users row (revokes its open link). Throws on DB errors. */
export async function issueActivationLink(userId: string): Promise<ActivationLinkResult> {
  return issueForSubject(await findActivationSubjectById(userId));
}

/** True when this account needs an activation link and its app has no pages for it (card #819). */
export async function lacksAccountPages(userId: string): Promise<boolean> {
  const subject = await findActivationSubjectById(userId);
  if (!subject || (await isSubjectActivated(subject))) {
    return false;
  }
  return (await linkTargetOf(subject)).base === null;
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
