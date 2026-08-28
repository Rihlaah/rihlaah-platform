import { sendBrandedGuideActivationEmail, sendBrandedGuideAddedEmail } from '@/lib/email';
import { sendAlert } from '@/lib/monitoring/alert';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface GuideEmailInput {
  organizationId: string;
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

async function generateActivationLink(email: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const redirectTo = `${siteUrl}/reset-password`;

  const { data, error } = await supabase.auth.admin.generateLink({
    type: 'recovery',
    email,
    options: { redirectTo },
  });

  if (error || !data?.properties?.action_link) {
    return null;
  }

  return data.properties.action_link;
}

export async function sendGuideEmail(input: GuideEmailInput): Promise<string> {
  const { branding } = await getOrganizationBranding(input.organizationId);

  if (input.shouldSendActivation) {
    return sendActivationEmail({
      email: input.email,
      firstName: input.firstName,
      branding,
      organizationId: input.organizationId,
    });
  }

  const orgName = await fetchOrganizationName(input.organizationId);
  const result = await sendBrandedGuideAddedEmail({
    to: input.email,
    firstName: input.firstName,
    organizationName: orgName,
    branding,
  });

  if (!result.success) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.send-guide-added-email.unhandled',
      title: 'Unhandled error sending the guide-added email',
      organizationId: input.organizationId,
    });
  }

  return 'Begeleider toegevoegd en geïnformeerd per e-mail.';
}

interface SendActivationEmailParams {
  email: string;
  firstName: string;
  branding: Parameters<typeof sendBrandedGuideActivationEmail>[0]['branding'];
  organizationId: string;
}

async function sendActivationEmail({
  email,
  firstName,
  branding,
  organizationId,
}: SendActivationEmailParams): Promise<string> {
  const activationLink = await generateActivationLink(email);

  if (!activationLink) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.send-guide-activation-email.unhandled',
      title: 'Unhandled error generating a guide activation link',
      organizationId,
    });
    return 'Begeleider aangemaakt, maar activatiemail kon niet verstuurd worden.';
  }

  const result = await sendBrandedGuideActivationEmail({
    to: email,
    firstName,
    activationLink,
    branding,
  });

  if (!result.success) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.send-guide-activation-email.unhandled',
      title: 'Unhandled error sending the guide activation email',
      organizationId,
    });
  }

  return 'Begeleider aangemaakt en activatiemail verstuurd.';
}
