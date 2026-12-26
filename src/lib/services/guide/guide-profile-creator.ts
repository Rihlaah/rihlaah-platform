import { throwIfAppDisabled } from '@/lib/auth/app-disabled';
import { dutchText } from '@/lib/i18n/dutch-text';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Card #703: the Dutch prefix comes from the nl catalog (trips.guides.profileErrors);
// the server action shows it in the language of the request.
const profileErrorText = dutchText('trips.guides.profileErrors');

function profileError(step: string, detail: string): string {
  return profileErrorText(step, { detail });
}

interface GuideFormData {
  email: string;
  first_name: string;
  last_name: string;
  mobile?: string;
  profile_photo_url?: string;
  [key: string]: unknown;
}

export interface UpsertUserInput {
  authUserId: string;
  organizationId: string;
  formData: GuideFormData;
  /** Stored as `created_by`; null when an admin acts through an org grant. */
  createdByUserId: string | null;
}

function sanitizeGuideData(input: UpsertUserInput): Record<string, unknown> {
  const { formData, organizationId, authUserId, createdByUserId: createdBy } = input;
  const data: Record<string, unknown> = {
    ...formData,
    organization_id: organizationId,
    auth_user_id: authUserId,
    document_verification_status: 'pending',
    created_by: createdBy,
  };

  for (const key of Object.keys(data)) {
    if (data[key] === '') {
      data[key] = null;
    }
  }

  delete data.status;
  if (!data.profile_photo_url) {
    delete data.profile_photo_url;
  }

  return data;
}

export interface UpsertedUserRecord {
  userId: string;
  /** True when this request inserted the row. */
  inserted: boolean;
}

export async function upsertUserRecord({
  authUserId,
  organizationId,
  formData,
  createdByUserId,
}: UpsertUserInput): Promise<UpsertedUserRecord> {
  const supabase = getSupabaseAdmin();

  const { data: existing, error: fetchError } = await supabase
    .from('users')
    .select('id, role')
    .eq('auth_user_id', authUserId)
    .eq('organization_id', organizationId)
    .maybeSingle();

  if (fetchError) {
    throw new Error(profileError('checkUser', fetchError.message));
  }

  if (existing) {
    const userId = await updateUserGuideRole(existing.id, existing.role ?? []);
    return { userId, inserted: false };
  }

  const userId = await insertNewUser({ authUserId, organizationId, formData, createdByUserId });
  return { userId, inserted: true };
}

async function updateUserGuideRole(userId: string, currentRoles: string[]): Promise<string> {
  if (currentRoles.includes('guide')) {
    return userId;
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('users')
    .update({ role: [...currentRoles, 'guide'] })
    .eq('id', userId);

  if (error) {
    throwIfAppDisabled(error);
    throw new Error(profileError('updateRoles', error.message));
  }
  return userId;
}

async function insertNewUser({
  authUserId,
  organizationId,
  formData,
  createdByUserId,
}: UpsertUserInput): Promise<string> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('users')
    .insert({
      auth_user_id: authUserId,
      organization_id: organizationId,
      email: formData.email,
      first_name: formData.first_name,
      last_name: formData.last_name,
      mobile: formData.mobile,
      role: ['guide'],
      status: 'active',
      created_by: createdByUserId,
    })
    .select('id')
    .single();

  if (error) {
    throwIfAppDisabled(error);
    throw new Error(profileError('createUser', error.message));
  }
  return data.id;
}

const LOGIN_TABLES = ['pilgrims', 'guides', 'users'] as const;

interface CreatedLogin {
  authUserId: string;
  /** The `users` row this request inserted, if any. */
  ownUserRowId: string | null;
}

async function tableUsesLogin(
  table: (typeof LOGIN_TABLES)[number],
  { authUserId, ownUserRowId }: CreatedLogin,
): Promise<boolean> {
  let query = getSupabaseAdmin().from(table).select('id').eq('auth_user_id', authUserId);
  if (table === 'users' && ownUserRowId) {
    query = query.neq('id', ownUserRowId);
  }
  const { data, error } = await query.limit(1);
  return Boolean(error) || (data ?? []).length > 0;
}

/**
 * True when a row that this request did not make uses the login it created, in
 * any organization. A failed query counts as in use: the login then stays.
 */
export async function createdLoginInUse(login: CreatedLogin): Promise<boolean> {
  const answers = await Promise.all(LOGIN_TABLES.map((table) => tableUsesLogin(table, login)));
  return answers.includes(true);
}

export async function upsertGuideRecord(input: UpsertUserInput): Promise<string> {
  const supabase = getSupabaseAdmin();
  const guideData = sanitizeGuideData(input);

  const { data: existing, error: fetchError } = await supabase
    .from('guides')
    .select('id')
    .eq('auth_user_id', input.authUserId)
    .eq('organization_id', input.organizationId)
    .maybeSingle();

  if (fetchError) {
    throw new Error(profileError('checkGuide', fetchError.message));
  }

  if (existing) {
    const { error } = await supabase.from('guides').update(guideData).eq('id', existing.id);
    if (error) {
      throwIfAppDisabled(error);
      throw new Error(profileError('updateGuide', error.message));
    }
    return existing.id;
  }

  const { data, error } = await supabase.from('guides').insert(guideData).select('id').single();
  if (error) {
    throwIfAppDisabled(error);
    throw new Error(profileError('createGuide', error.message));
  }
  return data.id;
}
