import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedPasswordResetEmail } from '@/lib/email';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { User } from '@supabase/supabase-js';

interface PasswordResetResult {
  success: boolean;
  error?: string;
}

// Card #587: the only lookup of a login by address is the backend's exact
// rpc_auth_user_id_by_email (service role), never a listUsers scan.
async function findUserByEmail(email: string): Promise<User | null> {
  const supabase = getSupabaseAdmin();
  const { data: authUserId, error } = await supabase.rpc('rpc_auth_user_id_by_email', {
    p_email: email,
  });
  if (error || typeof authUserId !== 'string') {
    return null;
  }
  const { data } = await supabase.auth.admin.getUserById(authUserId);
  return data.user ?? null;
}

export async function processPasswordReset(email: string): Promise<PasswordResetResult> {
  const authUser = await findUserByEmail(email);
  if (!authUser) {
    return { success: true };
  }

  const publicUser = await fetchPublicUser(authUser.id);
  const branding = await resolveBranding(publicUser?.organization_id);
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
    organizationId: publicUser?.organization_id,
  });
}

async function fetchPublicUser(
  authUserId: string,
): Promise<{ organization_id: string | null; first_name: string | null } | null> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('users')
    .select('id, organization_id, first_name, last_name')
    .eq('auth_user_id', authUserId)
    .maybeSingle();

  if (error) {
    return null;
  }

  return data;
}

async function resolveBranding(organizationId: string | null | undefined) {
  const orgId = organizationId || '';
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
  publicUser: { first_name: string | null } | null,
  userMetadata?: Record<string, string>,
): string {
  if (publicUser?.first_name) {
    return publicUser.first_name;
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
  organizationId: string | null | undefined;
}

async function sendResetEmail(input: ResetEmailInput): Promise<PasswordResetResult> {
  const result = await sendBrandedPasswordResetEmail({
    to: input.email,
    userName: input.userName,
    resetLink: input.resetLink,
    branding: input.branding,
    organizationId: input.organizationId || null,
  });

  if (!result.success) {
    return { success: false, error: 'Failed to send email' };
  }

  return { success: true };
}
