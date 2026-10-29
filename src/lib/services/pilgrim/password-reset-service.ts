import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedPasswordResetEmail } from '@/lib/email';
import { sendAlert } from '@/lib/monitoring/alert';
import { refusePilgrimAccess } from '@/lib/services/pilgrim/pilgrim-organization-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface PasswordResetResult {
  success: boolean;
  message: string;
}

interface PilgrimRecord {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  organization_id: string;
  auth_user_id: string | null;
}

async function fetchPilgrim(pilgrimId: string): Promise<PilgrimRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('id, first_name, last_name, email, organization_id, auth_user_id')
    .eq('id', pilgrimId)
    .single();

  if (error || !data) {
    return null;
  }
  return data as PilgrimRecord;
}

function validatePilgrimForReset(pilgrim: PilgrimRecord): string | null {
  if (!pilgrim.email) {
    return 'Deze pelgrim heeft geen e-mailadres.';
  }
  if (!pilgrim.auth_user_id) {
    return 'Deze pelgrim heeft geen gekoppeld account. Wachtwoord resetten is niet mogelijk.';
  }
  return null;
}

async function verifyUserRecord(pilgrim: PilgrimRecord): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id')
    .eq('auth_user_id', pilgrim.auth_user_id!)
    .eq('organization_id', pilgrim.organization_id)
    .maybeSingle();

  if (error) {
    return false;
  }
  return data !== null;
}

function buildRedirectUrl(): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  return `${siteUrl}/reset-password`;
}

async function generateRecoveryLink(email: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin().auth.admin.generateLink({
    type: 'recovery',
    email,
    options: { redirectTo: buildRedirectUrl() },
  });

  if (error || !data?.properties?.action_link) {
    return null;
  }
  return data.properties.action_link;
}

async function sendResetEmail(params: {
  email: string;
  userName: string;
  resetLink: string;
  organizationId: string;
}): Promise<boolean> {
  const { branding } = await getOrganizationBranding(params.organizationId);

  const result = await sendBrandedPasswordResetEmail({
    to: params.email,
    userName: params.userName,
    resetLink: params.resetLink,
    branding,
    organizationId: params.organizationId,
  });

  return result.success;
}

export async function resetPilgrimPassword(pilgrimId: string): Promise<PasswordResetResult> {
  try {
    const pilgrim = await fetchPilgrim(pilgrimId);
    if (!pilgrim) {
      return { success: false, message: 'Pelgrim niet gevonden.' };
    }

    const refusal = await refusePilgrimAccess(pilgrim.organization_id);
    if (refusal) {
      return refusal;
    }

    const validationError = validatePilgrimForReset(pilgrim);
    if (validationError) {
      return { success: false, message: validationError };
    }

    const hasUser = await verifyUserRecord(pilgrim);
    if (!hasUser) {
      return { success: false, message: 'Geen gebruikersaccount gevonden voor deze pelgrim.' };
    }

    const resetLink = await generateRecoveryLink(pilgrim.email!);
    if (!resetLink) {
      return { success: false, message: 'Fout bij het genereren van de reset link.' };
    }

    const sent = await sendResetEmail({
      email: pilgrim.email!,
      userName: pilgrim.first_name || 'Pelgrim',
      resetLink,
      organizationId: pilgrim.organization_id,
    });

    if (!sent) {
      return { success: false, message: 'Fout bij het versturen van de e-mail.' };
    }

    return { success: true, message: `Wachtwoord reset e-mail verstuurd naar ${pilgrim.email}` };
  } catch (error: unknown) {
    void sendAlert({
      severity: 'P2',
      eventKey: 'actions.reset-pilgrim-password.unhandled',
      title: 'Unhandled error resetting a pilgrim password',
      context: { pilgrimId },
    });
    const message =
      error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden.';
    return { success: false, message };
  }
}
