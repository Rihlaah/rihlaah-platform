import { DEFAULT_BRANDING } from '@/lib/constants/branding';
import { sendBrandedActivationEmail } from '@/lib/email';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface ActivationResult {
  success: boolean;
  error?: string;
}

export async function sendOrganizerActivation(
  email: string,
  firstName?: string,
): Promise<ActivationResult> {
  const activationLink = await generateActivationLink(email);
  if (!activationLink) {
    return { success: false, error: 'Failed to generate activation link' };
  }

  return sendActivationEmail(email, firstName, activationLink);
}

function buildRedirectUrl(): string {
  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.replace('/supabase', '') ||
    'https://rihlaah.com';

  return `${siteUrl}/reset-password`;
}

async function generateActivationLink(email: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const redirectUrl = buildRedirectUrl();

  const { data, error } = await supabase.auth.admin.generateLink({
    type: 'recovery',
    email,
    options: { redirectTo: redirectUrl },
  });

  if (error || !data?.properties?.action_link) {
    console.error('[send-organizer-activation] Error generating activation link:', error);
    return null;
  }

  return data.properties.action_link;
}

async function sendActivationEmail(
  email: string,
  firstName: string | undefined,
  activationLink: string,
): Promise<ActivationResult> {
  const result = await sendBrandedActivationEmail({
    to: email,
    firstName: firstName || 'Beste gebruiker',
    tripName: undefined,
    activationLink,
    branding: DEFAULT_BRANDING,
    organisationId: null,
  });

  if (!result.success) {
    console.error('[send-organizer-activation] Failed to send activation email:', result.error);
    return { success: false, error: 'Failed to send activation email' };
  }

  return { success: true };
}
