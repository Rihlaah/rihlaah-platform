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
    organizationId: null,
  });

  if (!result.success) {
    return { success: false, error: 'Failed to send activation email' };
  }

  return { success: true };
}

interface OrganizerUserRow {
  id: string;
  auth_user_id: string | null;
}

async function fetchOrganizerUserRows(organizationId: string): Promise<OrganizerUserRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, auth_user_id')
    .eq('organization_id', organizationId)
    .contains('role', ['organizer']);
  if (error || !data) {
    return [];
  }
  return data as OrganizerUserRow[];
}

async function hasNeverSignedIn(authUserId: string | null): Promise<boolean> {
  if (!authUserId) {
    return false;
  }
  const { data, error } = await getSupabaseAdmin().auth.admin.getUserById(authUserId);
  return !error && Boolean(data.user) && !data.user?.last_sign_in_at;
}

/** users.id of the organizers of an organization whose account was never signed in to. */
export async function findOrganizersAwaitingActivation(organizationId: string): Promise<string[]> {
  const rows = await fetchOrganizerUserRows(organizationId);
  const pending = await Promise.all(
    rows.map(async (row) => ((await hasNeverSignedIn(row.auth_user_id)) ? row.id : null)),
  );
  return pending.filter((id): id is string => id !== null);
}

/** A caller may only re-send activation mails to the organizers of their own organization. */
export async function isOrganizerOfOrganization(
  email: string,
  organizationId: string,
): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id')
    .eq('organization_id', organizationId)
    .ilike('email', email)
    .limit(1);
  return !error && (data?.length ?? 0) > 0;
}
