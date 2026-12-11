import { sendBrandedGuideActivationEmail, sendBrandedGuideAddedEmail } from '@/lib/email';
import { sendAlert } from '@/lib/monitoring/alert';
import { issueActivationLinkForAuthUser } from '@/lib/services/auth/account-activation-service';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Card #587 (F16): one message whichever mail went out, so the organizer
// cannot tell from the answer whether the address already had a login.
export const GUIDE_ADDED_MESSAGE =
  'Begeleider toegevoegd. Er is een e-mail verstuurd naar het opgegeven adres.';

interface GuideEmailInput {
  organizationId: string;
  authUserId: string;
  email: string;
  firstName: string;
  shouldSendActivation: boolean;
}

async function fetchOrganizationName(organizationId: string): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('organizations')
    .select('company_name')
    .eq('id', organizationId)
    .single();
  return data?.company_name ?? 'de organization';
}

// Card #618: an /activeren token link (14 days, single use), no longer a
// Supabase recovery link. 'already_activated' means the guide can sign in
// already, so they get the guide-added mail instead.
type GuideActivationLink = string | 'already_activated' | null;

async function generateActivationLink(
  authUserId: string,
  organizationId: string,
): Promise<GuideActivationLink> {
  try {
    const result = await issueActivationLinkForAuthUser(authUserId, organizationId);
    if (result.kind === 'issued') {
      return result.link;
    }
    return result.kind === 'already_activated' ? 'already_activated' : null;
  } catch (error) {
    console.error('[guide-email] activation link failed:', error);
    return null;
  }
}

export async function sendGuideEmail(input: GuideEmailInput): Promise<string> {
  const { branding } = await getOrganizationBranding(input.organizationId);

  if (input.shouldSendActivation) {
    const activationLink = await generateActivationLink(input.authUserId, input.organizationId);
    if (activationLink !== 'already_activated') {
      return sendActivationEmail({
        email: input.email,
        firstName: input.firstName,
        branding,
        organizationId: input.organizationId,
        activationLink,
      });
    }
  }

  return sendGuideAddedEmail(input, branding);
}

async function sendGuideAddedEmail(
  input: GuideEmailInput,
  branding: SendActivationEmailParams['branding'],
): Promise<string> {
  const orgName = await fetchOrganizationName(input.organizationId);
  const result = await sendBrandedGuideAddedEmail({
    to: input.email,
    firstName: input.firstName,
    organizationName: orgName,
    branding,
    organizationId: input.organizationId,
  });

  if (!result.success) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.send-guide-added-email.unhandled',
      title: 'Unhandled error sending the guide-added email',
      organizationId: input.organizationId,
    });
  }

  return GUIDE_ADDED_MESSAGE;
}

interface SendActivationEmailParams {
  email: string;
  firstName: string;
  branding: Parameters<typeof sendBrandedGuideActivationEmail>[0]['branding'];
  organizationId: string;
  activationLink: string | null;
}

async function sendActivationEmail({
  email,
  firstName,
  branding,
  organizationId,
  activationLink,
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
