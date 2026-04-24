import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface GuideFormData {
  email: string;
  voornaam: string;
  achternaam: string;
  mobiel?: string;
  profielfoto_url?: string;
  [key: string]: unknown;
}

interface UpsertUserInput {
  authUserId: string;
  organisatieId: string;
  formData: GuideFormData;
  createdByUserId: string;
}

function sanitizeGuideData(input: UpsertUserInput): Record<string, unknown> {
  const { formData, organisatieId, authUserId, createdByUserId: createdBy } = input;
  const data: Record<string, unknown> = {
    ...formData,
    organisatie_id: organisatieId,
    auth_user_id: authUserId,
    documenten_verificatiestatus: 'pending',
    created_by: createdBy,
  };

  for (const key of Object.keys(data)) {
    if (data[key] === '') {
      data[key] = null;
    }
  }

  delete data.status;
  if (!data.profielfoto_url) {
    delete data.profielfoto_url;
  }

  return data;
}

export async function upsertUserRecord({
  authUserId,
  organisatieId,
  formData,
  createdByUserId,
}: UpsertUserInput): Promise<string> {
  const supabase = getSupabaseAdmin();

  const { data: existing, error: fetchError } = await supabase
    .from('users')
    .select('id, role')
    .eq('auth_user_id', authUserId)
    .eq('organisatie_id', organisatieId)
    .maybeSingle();

  if (fetchError) {
    throw new Error(`Fout bij controleren gebruiker: ${fetchError.message}`);
  }

  if (existing) {
    return updateUserGuideRole(existing.id, existing.role ?? []);
  }

  return insertNewUser({ authUserId, organisatieId, formData, createdByUserId });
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
    throw new Error(`Fout bij updaten rollen: ${error.message}`);
  }
  return userId;
}

async function insertNewUser({
  authUserId,
  organisatieId,
  formData,
  createdByUserId,
}: UpsertUserInput): Promise<string> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('users')
    .insert({
      auth_user_id: authUserId,
      organisatie_id: organisatieId,
      email: formData.email,
      voornaam: formData.voornaam,
      achternaam: formData.achternaam,
      mobiel: formData.mobiel,
      role: ['guide'],
      status: 'actief',
      created_by: createdByUserId,
    })
    .select('id')
    .single();

  if (error) {
    throw new Error(`Fout bij aanmaken gebruiker: ${error.message}`);
  }
  return data.id;
}

export async function upsertGuideRecord(input: UpsertUserInput): Promise<string> {
  const supabase = getSupabaseAdmin();
  const guideData = sanitizeGuideData(input);

  const { data: existing, error: fetchError } = await supabase
    .from('guides')
    .select('id')
    .eq('auth_user_id', input.authUserId)
    .eq('organisatie_id', input.organisatieId)
    .maybeSingle();

  if (fetchError) {
    throw new Error(`Fout bij controleren gids: ${fetchError.message}`);
  }

  if (existing) {
    const { error } = await supabase.from('guides').update(guideData).eq('id', existing.id);
    if (error) {
      throw new Error(`Fout bij updaten gids: ${error.message}`);
    }
    return existing.id;
  }

  const { data, error } = await supabase.from('guides').insert(guideData).select('id').single();
  if (error) {
    throw new Error(`Fout bij aanmaken gids: ${error.message}`);
  }
  return data.id;
}
