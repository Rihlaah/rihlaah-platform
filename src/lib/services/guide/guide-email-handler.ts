import { sendBrandedGuideActivationEmail, sendBrandedGuideAddedEmail } from '@/lib/email';
import { sendAlert } from '@/lib/monitoring/alert';
import { findAppOfLogin } from '@/lib/repositories/login-app-repository';
import { isPlatformLogin } from '@/lib/repositories/platform-login-repository';
import { issueActivationLinkForAuthUser } from '@/lib/services/auth/account-activation-service';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { GUIDE_MESSAGES } from './guide-messages';

import type { AppOfLogin } from '@/lib/types/app-of-login';

// Card #587 (F16): one message whichever mail went out, so the organizer
// cannot tell from the answer whether the address already had a login.
export const GUIDE_ADDED_MESSAGE = GUIDE_MESSAGES.added;

interface GuideEmailInput {
  organizationId: string;
  authUserId: string;
  email: string;
  firstName: string;
  shouldSendActivation: boolean;
  /** Card #819: the app of the login, from provisioning; absent: Rihlaah. */
  appId?: string;
}

async function fetchOrganizationName(organizationId: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('organizations')
    .select('company_name')
    .eq('id', organizationId)
    .single();
  return data?.company_name ?? null;
}

// Card #618: an /activeren token link (14 days, single use), no longer a
// Supabase recovery link. 'already_activated' means the guide can sign in
// already, so they get the guide-added mail instead.
// Card #819: 'account_pages_missing' is an app login whose app has no pages: no mail at all.
type GuideActivationLink =
  | { link: string; app?: AppOfLogin; platformLogin?: true }
  | 'already_activated'
  | 'account_pages_missing'
  | null;

async function generateActivationLink(
  authUserId: string,
  organizationId: string,
): Promise<GuideActivationLink> {
  try {
    const result = await issueActivationLinkForAuthUser(authUserId, organizationId);
    if (result.kind === 'issued') {
      return { link: result.link, app: result.app, platformLogin: result.platformLogin };
    }
    const { kind } = result;
    return kind === 'already_activated' || kind === 'account_pages_missing' ? kind : null;
  } catch (error) {
    console.error('[guide-email] activation link failed:', error);
    return null;
  }
}

export async function sendGuideEmail(input: GuideEmailInput): Promise<string> {
  const { branding } = await getOrganizationBranding(input.organizationId);

  if (input.shouldSendActivation) {
    const activation = await generateActivationLink(input.authUserId, input.organizationId);
    if (activation === 'account_pages_missing') {
      return GUIDE_MESSAGES.addedWithoutAccountPages;
    }
    if (activation !== 'already_activated') {
      return sendActivationEmail({
        email: input.email,
        firstName: input.firstName,
        branding,
        organizationId: input.organizationId,
        activationLink: activation?.link ?? null,
        app: activation?.app,
        platformLogin: activation?.platformLogin,
      });
    }
  }

  return sendGuideAddedEmail(input, branding);
}

// Card #819: an app login is never mailed as a Rihlaah one, so without its app there is no mail.
// Nor is a mail sent when it cannot be told whether the Rihlaah login is a platform one.
async function addedMailAudience(
  input: GuideEmailInput,
): Promise<{ app?: AppOfLogin; platformLogin?: true } | null> {
  try {
    if ((input.appId ?? 'rihlaah') === 'rihlaah') {
      return (await isPlatformLogin(input.authUserId)) ? { platformLogin: true } : {};
    }
    const app = await findAppOfLogin(input.authUserId);
    return app ? { app } : {};
  } catch (error) {
    console.error('[guide-email] audience of the mail failed:', error);
    return null;
  }
}

function alertAddedMailFailure(organizationId: string): void {
  void sendAlert({
    severity: 'P3',
    eventKey: 'actions.send-guide-added-email.unhandled',
    title: 'Unhandled error sending the guide-added email',
    organizationId,
  });
}

async function sendGuideAddedEmail(
  input: GuideEmailInput,
  branding: SendActivationEmailParams['branding'],
): Promise<string> {
  const audience = await addedMailAudience(input);
  if (!audience) {
    alertAddedMailFailure(input.organizationId);
    return GUIDE_ADDED_MESSAGE;
  }
  const orgName = await fetchOrganizationName(input.organizationId);
  const result = await sendBrandedGuideAddedEmail({
    to: input.email,
    firstName: input.firstName,
    organizationName: orgName,
    branding,
    organizationId: input.organizationId,
    ...audience,
  });

  if (!result.success) {
    alertAddedMailFailure(input.organizationId);
  }

  return GUIDE_ADDED_MESSAGE;
}

interface SendActivationEmailParams {
  email: string;
  firstName: string;
  branding: Parameters<typeof sendBrandedGuideActivationEmail>[0]['branding'];
  organizationId: string;
  activationLink: string | null;
  app?: AppOfLogin;
  platformLogin?: true;
}

async function sendActivationEmail({
  email,
  firstName,
  branding,
  organizationId,
  activationLink,
  app,
  platformLogin,
}: SendActivationEmailParams): Promise<string> {
  if (!activationLink) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.send-guide-activation-email.unhandled',
      title: 'Unhandled error generating a guide activation link',
      organizationId,
    });
    return GUIDE_ADDED_MESSAGE;
  }

  const result = await sendBrandedGuideActivationEmail({
    to: email,
    firstName,
    activationLink,
    branding,
    organizationId,
    ...(app ? { app } : {}),
    ...(platformLogin ? { platformLogin } : {}),
  });

  if (!result.success) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.send-guide-activation-email.unhandled',
      title: 'Unhandled error sending the guide activation email',
      organizationId,
    });
  }

  return GUIDE_ADDED_MESSAGE;
}
