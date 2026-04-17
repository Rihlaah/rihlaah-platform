import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedPasswordResetEmail } from '@/lib/email';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { findUserByEmail } from './auth-user-service';

interface PasswordResetResult {
  success: boolean;
  error?: string;
}

export async function processPasswordReset(email: string): Promise<PasswordResetResult> {
  const authUser = await findUserByEmail(email);
  if (!authUser) {
    return { success: true };
  }

  const publicUser = await fetchPublicUser(authUser.id);
  const branding = await resolveBranding(publicUser?.organisatie_id);
  const resetLink = await generateRecoveryLink(email);

  if (!resetLink) {
    return { success: false, error: 'Failed to generate recovery link' };
  }

  const userName = resolveUserName(publicUser, authUser.user_metadata);

  return sendResetEmail({
    email,
    userName,
    resetLink,
    branding,
    organisationId: publicUser?.organisatie_id,
  });
}

async function fetchPublicUser(
  authUserId: string,
): Promise<{ organisatie_id: string | null; voornaam: string | null } | null> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('users')
    .select('id, organisatie_id, voornaam, achternaam')
    .eq('auth_user_id', authUserId)
    .maybeSingle();

  if (error) {
    return null;
  }

  return data;
}

async function resolveBranding(organisationId: string | null | undefined) {
  const orgId = organisationId || '';
  const { branding } = await getOrganizationBranding(orgId);
  return branding;
}

async function generateRecoveryLink(email: string): Promise<string | null> {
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

function resolveUserName(
  publicUser: { voornaam: string | null } | null,
  userMetadata?: Record<string, string>,
): string {
  if (publicUser?.voornaam) {
    return publicUser.voornaam;
  }

  if (userMetadata?.first_name) {
    return userMetadata.first_name;
  }

  return 'Beste gebruiker';
}

interface ResetEmailInput {
  email: string;
  userName: string;
  resetLink: string;
  branding: Awaited<ReturnType<typeof getOrganizationBranding>>['branding'];
  organisationId: string | null | undefined;
}

async function sendResetEmail(input: ResetEmailInput): Promise<PasswordResetResult> {
  const result = await sendBrandedPasswordResetEmail({
    to: input.email,
    userName: input.userName,
    resetLink: input.resetLink,
    branding: input.branding,
    organisationId: input.organisationId || null,
  });

  if (!result.success) {
    return { success: false, error: 'Failed to send email' };
  }

  return { success: true };
}
