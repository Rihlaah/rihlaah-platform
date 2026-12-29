import { DEFAULT_BRANDING } from '@/lib/constants/branding';
import { sendBrandedActivationEmail } from '@/lib/email';
import { issueActivationLink } from '@/lib/services/auth/account-activation-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface ActivationResult {
  success: boolean;
  error?: string;
}

export async function sendOrganizerActivation(
  email: string,
  firstName: string | undefined,
  organizationId: string,
): Promise<ActivationResult> {
  const activationLink = await generateActivationLink(email, organizationId);
  if (!activationLink) {
    return { success: false, error: 'Failed to generate activation link' };
  }

  return sendActivationEmail({ email, firstName, activationLink, organizationId });
}

/** Same mail for a users row the caller just created or linked (card #587). */
export async function sendOrganizerActivationToUser(input: {
  userId: string;
  email: string;
  firstName: string | undefined;
  organizationId: string;
}): Promise<ActivationResult> {
  const activationLink = await issueLinkForUser(input.userId);
  if (!activationLink) {
    return { success: false, error: 'Failed to generate activation link' };
  }
  return sendActivationEmail({ ...input, activationLink });
}

// Card #587 (F5): `_` and `%` in an address are wildcards for ilike, so the
// address is escaped; ilike then only ignores case, as before.
function exactEmailPattern(email: string): string {
  return email.trim().replace(/[\\%_]/g, (character) => `\\${character}`);
}

// Card #817: with an own app the same address can also have a row on the app
// login (a begeleider or pilgrim). Only the row of the Rihlaah login is the organizer's.
// Card #819: and only a row that holds the organizer role; other roles have their own re-invite.
async function findOrganizationUserId(
  email: string,
  organizationId: string,
): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id')
    .eq('organization_id', organizationId)
    .ilike('email', exactEmailPattern(email))
    .is('login_app_id', null)
    .contains('role', ['organizer'])
    .limit(1);
  if (error) {
    return null;
  }
  return (data?.[0]?.id as string | undefined) ?? null;
}

// Card #618: an /activeren token link (14 days, single use) instead of a
// Supabase recovery link. An organizer who can sign in already gets none.
async function generateActivationLink(
  email: string,
  organizationId: string,
): Promise<string | null> {
  const userId = await findOrganizationUserId(email, organizationId);
  return userId ? issueLinkForUser(userId) : null;
}

async function issueLinkForUser(userId: string): Promise<string | null> {
  try {
    const result = await issueActivationLink(userId);
    return result.kind === 'issued' ? result.link : null;
  } catch (error) {
    console.error('[organizer-activation] activation link failed:', error);
    return null;
  }
}

async function sendActivationEmail(input: {
  email: string;
  firstName: string | undefined;
  activationLink: string;
  organizationId: string;
}): Promise<ActivationResult> {
  const result = await sendBrandedActivationEmail({
    to: input.email,
    firstName: input.firstName || null,
    tripName: undefined,
    activationLink: input.activationLink,
    branding: DEFAULT_BRANDING,
    // Card #819: an organizer is mailed by Rihlaah, not from the company's own sender.
    platformLogin: true,
    // Card #703: the organisation the organizer is activated in decides the language
    // of a recipient who has not chosen one.
    organizationId: input.organizationId,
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
    .ilike('email', exactEmailPattern(email))
    .is('login_app_id', null)
    .contains('role', ['organizer'])
    .limit(1);
  return !error && (data?.length ?? 0) > 0;
}
