import { sendBrandedGuideActivationEmail, sendBrandedGuideAddedEmail } from '@/lib/email';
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
    console.error('[guide-email] Error generating activation link:', error);
    return null;
  }

  return data.properties.action_link;
}

export async function sendGuideEmail(input: GuideEmailInput): Promise<string> {
  const { branding } = await getOrganizationBranding(input.organizationId);

  if (input.shouldSendActivation) {
    return sendActivationEmail(input.email, input.firstName, branding);
  }

  const orgName = await fetchOrganizationName(input.organizationId);
  await sendBrandedGuideAddedEmail({
    to: input.email,
    firstName: input.firstName,
    organizationName: orgName,
    branding,
  });

  return 'Begeleider toegevoegd en geïnformeerd per e-mail.';
}

async function sendActivationEmail(
  email: string,
  firstName: string,
  branding: Parameters<typeof sendBrandedGuideActivationEmail>[0]['branding'],
): Promise<string> {
  const activationLink = await generateActivationLink(email);

  if (!activationLink) {
    return 'Begeleider aangemaakt, maar activatiemail kon niet verstuurd worden.';
  }

  await sendBrandedGuideActivationEmail({
    to: email,
    firstName,
    activationLink,
    branding,
  });

  return 'Begeleider aangemaakt en activatiemail verstuurd.';
}
