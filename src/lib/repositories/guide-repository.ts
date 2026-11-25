import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { supabase } from '@/lib/supabase/client';

import type { Guide, GuideDocument, GuideFormData, GuideTravel } from '@/lib/types';

interface TripRecord {
  id: string;
  trip_name: string;
  start_date: string;
  end_date: string;
  status: string;
  trip_code: string;
  created_at?: string;
  updated_at?: string;
}

interface GroupTripRow {
  group: { trip: TripRecord | null } | null;
}

interface ExistingGuideRow {
  id: string;
  auth_user_id?: string;
  document_verification_status?: DocumentVerificationStatus;
}

interface ExistingUserRow {
  id: string;
  role: string[];
  email?: string;
}

interface CreateWithUserParams {
  organizationId: string;
  formData: GuideFormData;
  authUserId: string;
  createdBy?: string;
}

interface AddDocumentParams {
  guideId: string;
  documentName: string;
  documentUrl: string;
  documentType?: string;
}

type DocumentVerificationStatus = 'pending' | 'complete' | 'rejected';
type GenderValue = 'male' | 'female' | 'other';
type UserStatus = 'active' | 'inactive' | 'pending';

function buildGuidePersonalFields(formData: Partial<GuideFormData>) {
  return {
    date_of_birth: formData.date_of_birth || null,
    nationality: formData.nationality || null,
    gender: (formData.gender as GenderValue) || null,
    preferred_language: formData.preferred_language || null,
    address: formData.address || null,
    postal_code: formData.postal_code || null,
    city: formData.city || null,
  };
}

function buildGuideEmergencyAndDocumentFields(formData: Partial<GuideFormData>) {
  return {
    emergency_contact_relationship: formData.emergency_contact_relationship || null,
    emergency_contact_name: formData.emergency_contact_name || null,
    emergency_contact_mobile: formData.emergency_contact_mobile || null,
    passport_number: formData.passport_number || null,
    passport_expiry_date: formData.passport_expiry_date || null,
    visa_status: formData.visa_status || null,
    visa_expiry_date: formData.visa_expiry_date || null,
    medical_conditions: formData.medical_conditions || null,
    wheelchair: formData.wheelchair || false,
  };
}

function buildGuideFields(formData: Partial<GuideFormData>) {
  return {
    first_name: formData.first_name,
    last_name: formData.last_name,
    email: formData.email,
    mobile: formData.mobile,
    ...buildGuidePersonalFields(formData),
    ...buildGuideEmergencyAndDocumentFields(formData),
  };
}

function sortTripsByStartDateDescending(tripRecords: TripRecord[]) {
  return tripRecords.sort(
    (recordA, recordB) =>
      new Date(recordB.start_date).getTime() - new Date(recordA.start_date).getTime(),
  );
}

function mapTripRecordToGuideTravel(trip: TripRecord, guideId: string): GuideTravel {
  return {
    id: trip.id,
    guide_id: guideId,
    travel_name: trip.trip_name,
    travel_date: trip.start_date,
    travel_status: trip.status as GuideTravel['travel_status'],
    created_at: trip.created_at ?? new Date().toISOString(),
    updated_at: trip.updated_at ?? new Date().toISOString(),
  };
}

async function fetchDirectTripsByGuideId(guideId: string): Promise<TripRecord[]> {
  const { data, error } = await supabase
    .from('trips')
    .select('id, trip_name, start_date, end_date, status, trip_code')
    .eq('lead_guide_id', guideId);

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return data ?? [];
}

// Card #610: the guide's groups come from group_guides.
async function fetchGroupTripsByGuideId(guideId: string): Promise<TripRecord[]> {
  const { data, error } = await supabase
    .from('group_guides')
    .select(
      `
      group:groups!inner(
        trip:trips!inner(
          id,
          trip_name,
          start_date,
          end_date,
          status,
          trip_code
        )
      )
    `,
    )
    .eq('guide_id', guideId);

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return (data as unknown as GroupTripRow[])
    .map((row) => row.group?.trip ?? null)
    .filter((trip): trip is TripRecord => trip !== null);
}

function deduplicateTrips(directTrips: TripRecord[], groupTrips: TripRecord[]): TripRecord[] {
  const seenTripIds = new Set<string>();
  const uniqueTrips: TripRecord[] = [];

  for (const trip of [...directTrips, ...groupTrips]) {
    if (!seenTripIds.has(trip.id)) {
      seenTripIds.add(trip.id);
      uniqueTrips.push(trip);
    }
  }

  return uniqueTrips;
}

async function updateAuthUserEmail(authUserId: string, newEmail: string): Promise<void> {
  try {
    const supabaseAdmin = getSupabaseAdmin();
    await supabaseAdmin.auth.admin.updateUserById(authUserId, {
      email: newEmail,
    });
  } catch {
    // intentionally ignored
  }
}

async function upsertUserRecordForGuide(params: CreateWithUserParams): Promise<ExistingUserRow> {
  const { organizationId, formData, authUserId, createdBy } = params;

  const { data: existingUser } = await supabase
    .from('users')
    .select('*')
    .eq('auth_user_id', authUserId)
    .eq('organization_id', organizationId)
    .maybeSingle();

  if (existingUser) {
    return updateExistingUserWithGuideRole(existingUser as ExistingUserRow, formData);
  }

  return createNewUserWithGuideRole({ organizationId, formData, authUserId, createdBy });
}

async function updateExistingUserWithGuideRole(
  existingUser: ExistingUserRow,
  formData: GuideFormData,
): Promise<ExistingUserRow> {
  const currentRoles = Array.isArray(existingUser.role) ? existingUser.role : [existingUser.role];
  const updatedRoles = currentRoles.includes('guide') ? currentRoles : [...currentRoles, 'guide'];

  const { data: updatedUser, error: updateError } = await supabase
    .from('users')
    .update({
      role: updatedRoles,
      first_name: formData.first_name,
      last_name: formData.last_name,
      mobile: formData.mobile,
      status: formData.status as UserStatus,
      updated_at: new Date().toISOString(),
    })
    .eq('id', existingUser.id)
    .select()
    .single();

  if (updateError) {
    throw new Error(`Failed to update user account: ${updateError.message}`);
  }

  return updatedUser as ExistingUserRow;
}

async function createNewUserWithGuideRole(params: CreateWithUserParams): Promise<ExistingUserRow> {
  const { organizationId, formData, authUserId, createdBy } = params;

  const { data: newUser, error: userError } = await supabase
    .from('users')
    .insert({
      auth_user_id: authUserId,
      email: formData.email,
      first_name: formData.first_name,
      last_name: formData.last_name,
      mobile: formData.mobile,
      role: ['guide'] as const,
      organization_id: organizationId,
      status: formData.status as UserStatus,
      created_by: createdBy ?? null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (userError) {
    throwDuplicateEmailErrorIfApplicable(userError, 'begeleider');
    throw new Error(`Failed to create user account: ${userError.message}`);
  }

  return newUser as ExistingUserRow;
}

function throwDuplicateEmailErrorIfApplicable(
  error: { code: string; message: string },
  entityLabel: string,
): void {
  const isDuplicateError =
    error.code === '23505' ||
    error.message.includes('unique_user_email_per_org') ||
    error.message.includes('unique_guide_email_per_org') ||
    error.message.includes('duplicate key') ||
    error.message.includes('unique constraint');

  if (isDuplicateError) {
    throw new Error(
      `Er bestaat al een ${entityLabel} met dit e-mailadres. Update het profiel van de huidige ${entityLabel}, of gebruik een nieuw e-mailadres.`,
    );
  }
}

async function upsertGuideRecord(params: CreateWithUserParams): Promise<Guide> {
  const { organizationId, formData, authUserId, createdBy } = params;

  const { data: existingGuide } = await supabase
    .from('guides')
    .select('*')
    .eq('auth_user_id', authUserId)
    .eq('organization_id', organizationId)
    .maybeSingle();

  if (existingGuide) {
    return updateExistingGuideRecord(existingGuide as ExistingGuideRow, formData);
  }

  return createNewGuideRecord({ organizationId, formData, authUserId, createdBy });
}

async function updateExistingGuideRecord(
  existingGuide: ExistingGuideRow,
  formData: GuideFormData,
): Promise<Guide> {
  const guideUpdateData = {
    ...buildGuideFields(formData),
    preferred_language: formData.preferred_language || 'Nederlands',
    document_verification_status:
      existingGuide.document_verification_status ?? ('pending' as DocumentVerificationStatus),
    updated_at: new Date().toISOString(),
  };

  const { data: updatedGuide, error: updateError } = await supabase
    .from('guides')
    .update(guideUpdateData)
    .eq('id', existingGuide.id)
    .select()
    .single();

  if (updateError) {
    throw new Error(`Failed to update guide record: ${updateError.message}`);
  }

  return updatedGuide as Guide;
}

async function createNewGuideRecord(params: CreateWithUserParams): Promise<Guide> {
  const { organizationId, formData, authUserId, createdBy } = params;

  const guideData = {
    auth_user_id: authUserId,
    organization_id: organizationId,
    ...buildGuideFields(formData),
    preferred_language: formData.preferred_language || 'Nederlands',
    document_verification_status: 'pending' as DocumentVerificationStatus,
    created_by: createdBy,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const { data: newGuide, error: guideError } = await supabase
    .from('guides')
    .insert(guideData)
    .select()
    .single();

  if (guideError) {
    throwDuplicateEmailErrorIfApplicable(guideError, 'begeleider');
    throw new Error(`Failed to create guide record: ${guideError.message}`);
  }

  return newGuide as Guide;
}

async function deleteAuthUserViaApi(authUserId: string): Promise<void> {
  try {
    const response = await fetch('/api/auth/delete-user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: authUserId }),
    });

    if (!response.ok) {
      await response.json();
    }
  } catch {
    // intentionally ignored
  }
}

async function fetchCurrentGuideEmail(
  id: string,
): Promise<{ email: string; auth_user_id?: string }> {
  const { data: currentGuide, error: fetchError } = await supabase
    .from('guides')
    .select('email, auth_user_id')
    .eq('id', id)
    .single();

  if (fetchError) {
    throw new Error(`Database error: ${fetchError.message}`);
  }

  return currentGuide;
}

async function applyGuideUpdate(id: string, formData: Partial<GuideFormData>): Promise<Guide> {
  const updateData = {
    ...buildGuideFields(formData),
    profile_photo_url: formData.profile_photo_url ?? null,
    preferred_language: formData.preferred_language ?? null,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('guides')
    .update(updateData)
    .eq('id', id)
    .select()
    .single();

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return data as Guide;
}

export const guideService = {
  async getByOrganizationId(organizationId: string): Promise<Guide[]> {
    const { data, error } = await supabase
      .from('guides')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return (data ?? []) as Guide[];
  },

  async getById(id: string): Promise<Guide> {
    const { data, error } = await supabase.from('guides').select('*').eq('id', id).single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Guide;
  },

  async create(
    organizationId: string,
    formData: GuideFormData,
    createdBy?: string,
  ): Promise<Guide> {
    const guideData = {
      organization_id: organizationId,
      ...buildGuideFields(formData),
      preferred_language: formData.preferred_language || 'Nederlands',
      document_verification_status: 'pending' as DocumentVerificationStatus,
      created_by: createdBy,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase.from('guides').insert(guideData).select().single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Guide;
  },

  async createWithUser(
    params: CreateWithUserParams,
  ): Promise<{ guide: Guide; user: ExistingUserRow }> {
    const user = await upsertUserRecordForGuide(params);
    const guide = await upsertGuideRecord(params);

    return { guide, user };
  },

  async update(id: string, formData: Partial<GuideFormData>): Promise<Guide> {
    const currentGuide = await fetchCurrentGuideEmail(id);
    const updatedGuide = await applyGuideUpdate(id, formData);

    const emailChanged = formData.email && currentGuide.email !== formData.email;
    if (emailChanged && currentGuide.auth_user_id && formData.email) {
      await updateAuthUserEmail(currentGuide.auth_user_id, formData.email);
    }

    return updatedGuide;
  },

  async updateStatus(id: string, status: UserStatus): Promise<Guide> {
    const { data: guideData, error: fetchError } = await supabase
      .from('guides')
      .select('auth_user_id')
      .eq('id', id)
      .single();

    if (fetchError) {
      throw new Error(`Failed to fetch guide: ${fetchError.message}`);
    }

    if (!guideData?.auth_user_id) {
      throw new Error('Guide has no auth_user_id, cannot update user status');
    }

    const { error: userUpdateError } = await supabase
      .from('users')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('auth_user_id', guideData.auth_user_id)
      .contains('role', ['guide'])
      .select()
      .single();

    if (userUpdateError) {
      throw new Error(`Database error: ${userUpdateError.message}`);
    }

    const { data: guideResult, error: guideFetchError } = await supabase
      .from('guides')
      .select()
      .eq('id', id)
      .single();

    if (guideFetchError) {
      throw new Error(`Failed to fetch guide: ${guideFetchError.message}`);
    }

    return guideResult as Guide;
  },

  async updateProfilePhoto(id: string, profile_photo_url: string): Promise<Guide> {
    const { data, error } = await supabase
      .from('guides')
      .update({ profile_photo_url, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Guide;
  },

  async delete(id: string): Promise<null> {
    const { data: guide, error: fetchError } = await supabase
      .from('guides')
      .select('auth_user_id')
      .eq('id', id)
      .single();

    if (fetchError) {
      throw new Error(`Failed to find guide: ${fetchError.message}`);
    }

    const { error } = await supabase.from('guides').delete().eq('id', id);

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    if (guide?.auth_user_id) {
      await deleteAuthUserViaApi(guide.auth_user_id);
    }

    return null;
  },

  async getActiveCountByOrganizationId(organizationId: string): Promise<number> {
    const { count, error } = await supabase
      .from('guides')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('status', 'active');

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return count ?? 0;
  },

  async getByAuthUserId(authUserId: string, organizationId?: string): Promise<Guide | null> {
    const query = supabase.from('guides').select('*').eq('auth_user_id', authUserId);

    if (organizationId) {
      const { data, error } = await query.eq('organization_id', organizationId).single();

      if (error) {
        if (error.code === 'PGRST116') {
          return null;
        }
        throw new Error(`Database error: ${error.message}`);
      }

      return data as Guide;
    }

    const { data, error } = await query.limit(1).maybeSingle();

    if (error) {
      if (error.code === 'PGRST116' || error.message?.includes('multiple')) {
        throw new Error('Multiple guide records found. Please provide organization_id.');
      }
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Guide | null;
  },

  async getTravelsByGuideId(guideId: string): Promise<GuideTravel[]> {
    const directTrips = await fetchDirectTripsByGuideId(guideId);
    const groupTrips = await fetchGroupTripsByGuideId(guideId);

    const uniqueTrips = deduplicateTrips(directTrips, groupTrips);
    const sortedTrips = sortTripsByStartDateDescending(uniqueTrips);

    return sortedTrips.map((trip) => mapTripRecordToGuideTravel(trip, guideId));
  },

  async getDocumentsByGuideId(guideId: string): Promise<GuideDocument[]> {
    const { data, error } = await supabase
      .from('guide_documents')
      .select('*')
      .eq('guide_id', guideId)
      .order('upload_date', { ascending: false });

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as GuideDocument[];
  },

  async addDocument(params: AddDocumentParams): Promise<GuideDocument> {
    const { guideId, documentName, documentUrl, documentType } = params;

    const { data, error } = await supabase
      .from('guide_documents')
      .insert({
        guide_id: guideId,
        document_name: documentName,
        document_url: documentUrl,
        document_type: documentType,
      })
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as GuideDocument;
  },

  async updateDocumentFile(documentId: string, newDocumentUrl: string): Promise<GuideDocument> {
    const { data, error } = await supabase
      .from('guide_documents')
      .update({
        document_url: newDocumentUrl,
        upload_date: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', documentId)
      .select();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    if (!data || data.length === 0) {
      throw new Error('Document niet gevonden');
    }

    if (data.length > 1) {
      throw new Error('Meerdere documenten gevonden met hetzelfde ID');
    }

    return data[0] as GuideDocument;
  },

  async deleteDocument(documentId: string): Promise<true> {
    const { error } = await supabase.from('guide_documents').delete().eq('id', documentId);

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return true;
  },
};
