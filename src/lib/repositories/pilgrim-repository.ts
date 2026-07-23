import { getPilgrimDocuments } from '@/lib/actions/pilgrim-documents';
import { supabase } from '@/lib/supabase/client';

import { roomAssignmentService } from './room-repository';

import type { Pilgrim } from '@/lib/types';

interface PilgrimDocument {
  id: string;
  pilgrim_id: string;
  document_name: string;
  document_url: string;
  document_type?: string;
  upload_date: string;
  created_at: string;
  updated_at: string;
}

interface PilgrimNote {
  id: string;
  pilgrim_id: string;
  user_id: string;
  note_text: string;
  contact_method: string;
  contact_reason?: string | null;
  attachment_url?: string | null;
  attachment_urls?: string[] | null;
  created_at: string;
  updated_at: string;
  user?: {
    first_name: string;
    last_name: string;
  } | null;
}

interface BookingPilgrimRecord {
  booking_id: string;
}

interface OwnBookingPilgrimRow {
  booking_id: string;
  type: string;
  person_type_label: string | null;
}

interface DependentListRow {
  pilgrim_id: string;
  type: string;
  person_type_label: string | null;
}

export interface PilgrimMainBooker {
  first_name: string;
  last_name: string;
}

export interface PilgrimDependentInfo {
  personTypeLabel: string | null;
  mainBooker: PilgrimMainBooker | null;
}

interface RelatedPilgrimBookingRecord {
  id: string;
  pilgrim_id: string | null;
  first_name: string | null;
  last_name: string | null;
  booking: {
    id: string;
    booking_number: string;
    booking_status: string;
    trip: {
      id: string;
      trip_name: string;
      start_date: string;
      end_date: string;
    } | null;
  } | null;
  pilgrim: {
    id: string;
    first_name: string;
    last_name: string;
  } | null;
}

interface StoredRelationship {
  id: string;
  pilgrim_id: string;
  related_pilgrim_id: string;
  trip_id: string;
  relationship_type: string;
}

interface BookingPilgrimWithBooking {
  booking_id: string;
  bookings: unknown;
}

interface BookingRecord {
  id: string;
  booking_number: string;
  created_at: string;
  booking_status: string;
  payment_status: string;
  trip: { id: string; trip_name: string; start_date: string; end_date: string }[] | null;
}

interface CreateNoteParams {
  note_text: string;
  contact_method: string;
  contact_reason?: string;
  attachment_url?: string;
  attachment_urls?: string[];
}

interface RelatedPilgrimPayloadParams {
  item: RelatedPilgrimBookingRecord;
  relatedPilgrimId: string | null;
  storedRelationships: StoredRelationship[];
  relationType: string;
}

interface PilgrimRelationshipParams {
  pilgrimId: string;
  relatedPilgrimId: string;
  tripId: string;
  relationshipType: string;
}

interface UpdateNoteParams {
  note_text?: string;
  contact_method?: string;
  contact_reason?: string;
  attachment_urls?: string[] | null;
}

interface CreateWithUserParams {
  pilgrimData: Omit<Pilgrim, 'id' | 'created_at' | 'updated_at'>;
  authUserId: string;
  createdBy?: string;
  status?: 'active' | 'inactive';
}

type PilgrimCreateInput = Omit<Pilgrim, 'id' | 'created_at' | 'updated_at'>;

function normalizeAttachmentUrls(note: PilgrimNote): string[] {
  if (Array.isArray(note.attachment_urls)) {
    return note.attachment_urls;
  }
  if (note.attachment_url) {
    return [note.attachment_url];
  }
  return [];
}

function formatNoteName(note: PilgrimNote): string {
  return note.user ? `${note.user.first_name} ${note.user.last_name}` : 'Onbekende gebruiker';
}

function enrichNoteWithMeta(note: PilgrimNote) {
  return {
    ...note,
    attachment_urls: normalizeAttachmentUrls(note),
    user_name: formatNoteName(note),
  };
}

async function createUserRecord(
  pilgrimData: PilgrimCreateInput,
  authUserId: string,
  params: CreateWithUserParams,
): Promise<{ id: string }> {
  const { data: newUserData, error: userError } = await supabase
    .from('users')
    .insert({
      auth_user_id: authUserId,
      email: pilgrimData.email,
      first_name: pilgrimData.first_name,
      last_name: pilgrimData.last_name,
      role: ['pilgrim'],
      organization_id: pilgrimData.organization_id,
      status: params.status ?? 'inactive',
      created_by: params.createdBy ?? null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (userError) {
    throwDuplicatePilgrimEmailErrorIfApplicable(userError);
    throw new Error(`Failed to create user record: ${userError.message}`);
  }

  return newUserData as { id: string };
}

function throwDuplicatePilgrimEmailErrorIfApplicable(error: {
  code: string;
  message: string;
}): void {
  const isDuplicateError =
    error.code === '23505' ||
    error.message.includes('unique_user_email_per_org') ||
    error.message.includes('unique_pilgrim_email_per_org') ||
    error.message.includes('duplicate key') ||
    error.message.includes('unique constraint');

  if (isDuplicateError) {
    throw new Error(
      'Er bestaat al een pelgrim met dit e-mailadres. Update het profiel van de huidige pelgrim, of gebruik een nieuw e-mailadres.',
    );
  }
}

async function rollbackUserCreation(userId: string): Promise<void> {
  try {
    await supabase.from('users').delete().eq('id', userId);
  } catch {
    // intentionally ignored
  }
}

async function createPilgrimRecord(
  pilgrimData: PilgrimCreateInput,
  authUserId: string,
  rollbackUserId?: string,
): Promise<Pilgrim> {
  const { data: pilgrimRecord, error: pilgrimError } = await supabase
    .from('pilgrims')
    .insert({
      ...pilgrimData,
      auth_user_id: authUserId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (pilgrimError) {
    if (rollbackUserId) {
      await rollbackUserCreation(rollbackUserId);
    }

    throwDuplicatePilgrimEmailErrorIfApplicable(pilgrimError);
    throw new Error(`Failed to create pilgrim record: ${pilgrimError.message}`);
  }

  return pilgrimRecord as Pilgrim;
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

async function removePilgrimFromRoomsBeforeDeletion(pilgrimId: string): Promise<void> {
  try {
    const removedAssignments = await roomAssignmentService.removePilgrimFromAllRooms(pilgrimId);
    if (removedAssignments.length > 0) {
      // Room assignments removed silently — no logging needed
    }
  } catch {
    // intentionally ignored
  }
}

async function fetchStoredRelationships(
  pilgrimId: string,
  tripIds: string[],
): Promise<StoredRelationship[]> {
  if (tripIds.length === 0) {
    return [];
  }

  const { data: relationshipsData, error: relationshipsError } = await supabase
    .from('pilgrim_relationships')
    .select('*')
    .eq('pilgrim_id', pilgrimId)
    .in('trip_id', tripIds);

  if (relationshipsError) {
    return [];
  }

  return (relationshipsData ?? []) as StoredRelationship[];
}

function buildRelationshipMap(storedRelationships: StoredRelationship[]): Map<string, string> {
  const relationshipMap = new Map<string, string>();
  for (const rel of storedRelationships) {
    relationshipMap.set(`${rel.related_pilgrim_id}-${rel.trip_id}`, rel.relationship_type);
  }
  return relationshipMap;
}

function extractPilgrimIdentity(item: RelatedPilgrimBookingRecord) {
  const pilgrim = item.pilgrim;
  return {
    first_name: pilgrim?.first_name ?? item.first_name ?? '-',
    last_name: pilgrim?.last_name ?? item.last_name ?? '-',
    relatedPilgrimId: item.pilgrim_id ?? pilgrim?.id ?? null,
  };
}

function findStoredRelationshipId(
  storedRelationships: StoredRelationship[],
  relatedPilgrimId: string | null,
  tripId: string | null,
): string | undefined {
  return storedRelationships.find(
    (rel) => rel.related_pilgrim_id === relatedPilgrimId && rel.trip_id === tripId,
  )?.id;
}

function lookupStoredRelationType(
  relatedPilgrimId: string | null,
  tripId: string | null,
  relationshipMap: Map<string, string>,
): string {
  if (!relatedPilgrimId || !tripId) {
    return 'mede-boeker';
  }
  return relationshipMap.get(`${relatedPilgrimId}-${tripId}`) ?? 'mede-boeker';
}

function buildTripFields(
  trip: RelatedPilgrimBookingRecord['booking'] extends null
    ? null
    : { id: string; trip_name: string; start_date: string; end_date: string } | null | undefined,
) {
  return {
    reis: trip?.trip_name ?? 'Onbekende reis',
    trip_id: trip?.id ?? null,
    start_date: trip?.start_date,
    end_date: trip?.end_date,
  };
}

function buildRelatedPilgrimPayload(params: RelatedPilgrimPayloadParams) {
  const { item, relatedPilgrimId, storedRelationships, relationType } = params;
  const booking = item.booking;
  const trip = booking?.trip ?? null;
  const { first_name, last_name } = extractPilgrimIdentity(item);
  const tripId = trip?.id ?? null;

  return {
    id: relatedPilgrimId,
    first_name,
    last_name,
    relatie: relationType,
    ...buildTripFields(trip),
    booking_number: booking?.booking_number,
    booking_status: booking?.booking_status,
    relationship_id: findStoredRelationshipId(storedRelationships, relatedPilgrimId, tripId),
  };
}

function mapRelatedPilgrimRecord(
  item: RelatedPilgrimBookingRecord,
  relationshipMap: Map<string, string>,
  storedRelationships: StoredRelationship[],
) {
  const { relatedPilgrimId } = extractPilgrimIdentity(item);
  const tripId = item.booking?.trip?.id ?? null;
  const relationType = lookupStoredRelationType(relatedPilgrimId, tripId, relationshipMap);

  return buildRelatedPilgrimPayload({ item, relatedPilgrimId, storedRelationships, relationType });
}

const NON_UPDATABLE_PILGRIM_FIELDS = ['id', 'created_at', 'search_text'] as const;

function stripNonUpdatablePilgrimFields(
  data: Partial<PilgrimCreateInput>,
): Partial<PilgrimCreateInput> {
  const sanitized: Record<string, unknown> = { ...data };
  for (const field of NON_UPDATABLE_PILGRIM_FIELDS) {
    delete sanitized[field];
  }
  return sanitized as Partial<PilgrimCreateInput>;
}

// A pilgrim counts as "dependent" when their most recent booking_pilgrims
// row has a type other than 'main' (booking_pilgrims.type is the source of
// truth for this — pilgrims has no type/person_type_label column of its
// own). No booking link, or a 'main' row, means "not dependent".
async function fetchOwnBookingPilgrimRow(pilgrimId: string): Promise<OwnBookingPilgrimRow | null> {
  const { data, error } = await supabase
    .from('booking_pilgrims')
    .select('booking_id, type, person_type_label')
    .eq('pilgrim_id', pilgrimId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('[pilgrimService.getDependentInfo] failed to load booking_pilgrims row:', error);
    return null;
  }
  return data as OwnBookingPilgrimRow | null;
}

async function fetchMainBookerForBooking(bookingId: string): Promise<PilgrimMainBooker | null> {
  const { data, error } = await supabase
    .from('booking_pilgrims')
    .select('first_name, last_name')
    .eq('booking_id', bookingId)
    .eq('type', 'main')
    .maybeSingle();

  if (error) {
    console.error('[pilgrimService.getDependentInfo] failed to load main booker:', error);
    return null;
  }
  return data as PilgrimMainBooker | null;
}

// Keeps only the most recent booking_pilgrims row per pilgrim_id (rows must
// already be ordered newest-first), then drops main-booker rows.
function buildDependentLabelMap(rows: DependentListRow[]): Map<string, string | null> {
  const latestRowByPilgrimId = new Map<string, DependentListRow>();
  for (const row of rows) {
    if (!latestRowByPilgrimId.has(row.pilgrim_id)) {
      latestRowByPilgrimId.set(row.pilgrim_id, row);
    }
  }

  const labelMap = new Map<string, string | null>();
  for (const [pilgrimId, row] of latestRowByPilgrimId) {
    if (row.type !== 'main') {
      labelMap.set(pilgrimId, row.person_type_label);
    }
  }
  return labelMap;
}

export const pilgrimService = {
  async getAll(): Promise<Pilgrim[]> {
    const { data, error } = await supabase
      .from('pilgrims')
      .select('*')
      .order('last_name', { ascending: true });

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return (data ?? []) as Pilgrim[];
  },

  async getByOrganizationId(organizationId: string) {
    const { data, error } = await supabase
      .from('pilgrims')
      .select(
        `
        *,
        trip_pilgrims(
          trip_id,
          trips(
            id,
            trip_name
          )
        )
      `,
      )
      .eq('organization_id', organizationId)
      .order('last_name', { ascending: true });

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data ?? [];
  },

  async getById(pilgrimId: string): Promise<Pilgrim> {
    const { data, error } = await supabase
      .from('pilgrims')
      .select('*')
      .eq('id', pilgrimId)
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Pilgrim;
  },

  async getByAuthUserId(authUserId: string, organizationId?: string): Promise<Pilgrim | null> {
    const query = supabase.from('pilgrims').select('*').eq('auth_user_id', authUserId);

    if (organizationId) {
      const { data, error } = await query.eq('organization_id', organizationId).single();

      if (error) {
        throw new Error(`Database error: ${error.message}`);
      }

      return data as Pilgrim;
    }

    const { data, error } = await query.limit(1).maybeSingle();

    if (error) {
      if (error.code === 'PGRST116' || error.message?.includes('multiple')) {
        throw new Error('Multiple pilgrim records found. Please provide organization_id.');
      }
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Pilgrim | null;
  },

  /**
   * Dependent-pilgrim info for the profile page notice + type label. Returns
   * null when the pilgrim has no booking link or is the main booker — the
   * caller renders no badge/notice in that case (unchanged UI).
   */
  async getDependentInfo(pilgrimId: string): Promise<PilgrimDependentInfo | null> {
    const ownRow = await fetchOwnBookingPilgrimRow(pilgrimId);
    if (!ownRow || ownRow.type === 'main') {
      return null;
    }

    const mainBooker = await fetchMainBookerForBooking(ownRow.booking_id);
    return { personTypeLabel: ownRow.person_type_label, mainBooker };
  },

  /**
   * Batched dependent-status lookup for the pelgrims overview list. Returns
   * pilgrim_id -> person_type_label for every dependent pilgrim in the
   * given list; pilgrims absent from the map are not dependents.
   */
  async getDependentLabelsByPilgrimIds(pilgrimIds: string[]): Promise<Map<string, string | null>> {
    if (pilgrimIds.length === 0) {
      return new Map();
    }

    const { data, error } = await supabase
      .from('booking_pilgrims')
      .select('pilgrim_id, type, person_type_label, created_at')
      .in('pilgrim_id', pilgrimIds)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[pilgrimService.getDependentLabelsByPilgrimIds] failed to load rows:', error);
      return new Map();
    }

    return buildDependentLabelMap((data ?? []) as DependentListRow[]);
  },

  async getAvailableForTrip(tripId: string, organizationId: string): Promise<Pilgrim[]> {
    const { data: allPilgrims, error: pilgrimsError } = await supabase
      .from('pilgrims')
      .select('*')
      .eq('organization_id', organizationId);

    if (pilgrimsError) {
      throw new Error(`Database error: ${pilgrimsError.message}`);
    }

    if (!allPilgrims || allPilgrims.length === 0) {
      return [];
    }

    return filterAvailablePilgrims(allPilgrims as Pilgrim[], tripId, organizationId);
  },

  async create(pilgrimData: PilgrimCreateInput): Promise<Pilgrim> {
    const { data, error } = await supabase
      .from('pilgrims')
      .insert({
        ...pilgrimData,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Pilgrim;
  },

  async update(pilgrimId: string, pilgrimData: Partial<PilgrimCreateInput>): Promise<Pilgrim> {
    const updatePayload = stripNonUpdatablePilgrimFields(pilgrimData);
    const { data, error } = await supabase
      .from('pilgrims')
      .update({ ...updatePayload, updated_at: new Date().toISOString() })
      .eq('id', pilgrimId)
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Pilgrim;
  },

  async updateStatus(pilgrimId: string, _status: 'Actief' | 'Inactief'): Promise<Pilgrim> {
    const { data, error } = await supabase.from('pilgrims').select().eq('id', pilgrimId).single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return data as Pilgrim;
  },

  async delete(pilgrimId: string): Promise<void> {
    const { data: pilgrim, error: fetchError } = await supabase
      .from('pilgrims')
      .select('auth_user_id')
      .eq('id', pilgrimId)
      .single();

    if (fetchError) {
      throw new Error(`Failed to find pilgrim: ${fetchError.message}`);
    }

    await removePilgrimFromRoomsBeforeDeletion(pilgrimId);

    const { error: deleteError } = await supabase.from('pilgrims').delete().eq('id', pilgrimId);

    if (deleteError) {
      throw new Error(`Database error: ${deleteError.message}`);
    }

    if (pilgrim?.auth_user_id) {
      await deleteAuthUserViaApi(pilgrim.auth_user_id);
    }
  },

  // eslint-disable-next-line max-params -- backward-compatible public API
  async createWithUser(
    pilgrimData: Omit<Pilgrim, 'id' | 'created_at' | 'updated_at'>,
    _password: string,
    authUserId: string,
    createdBy?: string,
    status?: 'active' | 'inactive',
  ): Promise<{ pilgrim: Pilgrim; user: { id: string } }> {
    const { data: existingUser } = await supabase
      .from('users')
      .select('*')
      .eq('auth_user_id', authUserId)
      .eq('organization_id', pilgrimData.organization_id)
      .maybeSingle();

    let userData: { id: string };
    let userWasCreated = false;

    if (existingUser) {
      userData = existingUser as { id: string };
    } else {
      userData = await createUserRecord(pilgrimData, authUserId, {
        pilgrimData,
        authUserId,
        createdBy,
        status,
      });
      userWasCreated = true;
    }

    const pilgrimRecord = await createPilgrimRecord(
      pilgrimData,
      authUserId,
      userWasCreated ? userData.id : undefined,
    );

    return { pilgrim: pilgrimRecord, user: userData };
  },

  async getTripsByPilgrimId(pilgrimId: string) {
    const { data, error } = await supabase
      .from('trip_pilgrims')
      .select(
        `
        *,
        trips(
          id,
          trip_name,
          trip_code,
          start_date,
          end_date,
          status
        )
      `,
      )
      .eq('pilgrim_id', pilgrimId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return (data ?? []).map((item) => ({
      ...(item.trips as object),
      group_name: (item as { group_name?: string }).group_name,
    }));
  },

  async getDocumentsByPilgrimId(pilgrimId: string): Promise<PilgrimDocument[]> {
    // Read via a server action with the service-role client so the result
    // does not depend on the caller's RLS evaluation. The write path
    // (uploadPilgrimDocument) already uses the admin client, so reads must
    // match — otherwise rows inserted by an organizer can become invisible
    // after refresh when RLS scoping fails to resolve through joins.
    const rows = await getPilgrimDocuments(pilgrimId);
    return rows as PilgrimDocument[];
  },

  async deleteDocument(documentId: string): Promise<true> {
    const { error } = await supabase.from('pilgrim_documents').delete().eq('id', documentId);

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return true;
  },

  async getRelatedPilgrims(pilgrimId: string) {
    const { data: pilgrimBookingRecords, error: bookingsError } = await supabase
      .from('booking_pilgrims')
      .select('booking_id')
      .eq('pilgrim_id', pilgrimId);

    if (bookingsError) {
      throw new Error(`Database error: ${bookingsError.message}`);
    }

    if (!pilgrimBookingRecords || pilgrimBookingRecords.length === 0) {
      return [];
    }

    return fetchAndMapRelatedPilgrims(
      pilgrimId,
      (pilgrimBookingRecords as BookingPilgrimRecord[])
        .map((record) => record.booking_id)
        .filter(Boolean),
    );
  },

  async getBookingsByPilgrimId(pilgrimId: string) {
    const { data: bookingPilgrims, error: bookingPilgrimsError } = await supabase
      .from('booking_pilgrims')
      .select(
        `
        booking_id,
        bookings(
          id,
          booking_number,
          created_at,
          booking_status,
          payment_status,
          trip:trips!left(
            id,
            trip_name,
            start_date,
            end_date
          )
        )
      `,
      )
      .eq('pilgrim_id', pilgrimId);

    if (bookingPilgrimsError) {
      throw new Error(`Database error: ${bookingPilgrimsError.message}`);
    }

    if (!bookingPilgrims || bookingPilgrims.length === 0) {
      return [];
    }

    return (bookingPilgrims as BookingPilgrimWithBooking[])
      .filter((bp) => bp.bookings)
      .map((bp) => {
        const bk = bp.bookings as unknown as BookingRecord;
        return {
          id: bk.id,
          booking_number: bk.booking_number,
          created_at: bk.created_at,
          booking_status: bk.booking_status,
          payment_status: bk.payment_status,
          trip: bk.trip,
        };
      })
      .sort(
        (bookingA, bookingB) =>
          new Date(bookingB.created_at).getTime() - new Date(bookingA.created_at).getTime(),
      );
  },

  // eslint-disable-next-line max-params -- backward-compatible public API
  async updatePilgrimRelationship(
    pilgrimId: string,
    relatedPilgrimId: string,
    tripId: string,
    relationshipType: string,
  ): Promise<true> {
    const { data: existingRelationship, error: checkError } = await supabase
      .from('pilgrim_relationships')
      .select('id')
      .eq('pilgrim_id', pilgrimId)
      .eq('related_pilgrim_id', relatedPilgrimId)
      .eq('trip_id', tripId)
      .single();

    if (checkError && checkError.code !== 'PGRST116') {
      throw new Error(`Database error: ${checkError.message}`);
    }

    if (existingRelationship) {
      await updateExistingRelationship(existingRelationship.id, relationshipType);
    } else {
      await createNewRelationship({ pilgrimId, relatedPilgrimId, tripId, relationshipType });
    }

    return true;
  },

  async getNotesByPilgrimId(pilgrimId: string) {
    const { data, error } = await supabase
      .from('pilgrim_notes')
      .select(
        `
        *,
        user:users(
          first_name,
          last_name
        )
      `,
      )
      .eq('pilgrim_id', pilgrimId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return (data ?? []).map((note) => enrichNoteWithMeta(note as PilgrimNote));
  },

  async createNote(pilgrimId: string, userId: string, noteData: CreateNoteParams) {
    const { data, error } = await supabase
      .from('pilgrim_notes')
      .insert({
        pilgrim_id: pilgrimId,
        user_id: userId,
        note_text: noteData.note_text,
        contact_method: noteData.contact_method,
        contact_reason: noteData.contact_reason ?? null,
        attachment_url: noteData.attachment_url ?? null,
        attachment_urls:
          noteData.attachment_urls && noteData.attachment_urls.length > 0
            ? noteData.attachment_urls
            : undefined,
      })
      .select(
        `
        *,
        user:users(
          first_name,
          last_name
        )
      `,
      )
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return enrichNoteWithMeta(data as PilgrimNote);
  },

  async updateNote(noteId: string, noteData: UpdateNoteParams) {
    const { data, error } = await supabase
      .from('pilgrim_notes')
      .update(noteData)
      .eq('id', noteId)
      .select(
        `
        *,
        user:users(
          first_name,
          last_name
        )
      `,
      )
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return enrichNoteWithMeta(data as PilgrimNote);
  },

  async deleteNote(noteId: string): Promise<true> {
    const { error } = await supabase.from('pilgrim_notes').delete().eq('id', noteId);

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    return true;
  },
};

async function fetchOverlappingTripIds(params: {
  tripId: string;
  organizationId: string;
  targetStart: string;
  targetEnd: string;
}): Promise<string[]> {
  // Strict overlap: same-day boundary (A.end == B.start) is NOT an overlap
  const { data, error } = await supabase
    .from('trips')
    .select('id')
    .eq('organization_id', params.organizationId)
    .neq('id', params.tripId)
    .lt('start_date', params.targetEnd)
    .gt('end_date', params.targetStart);

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return (data ?? []).map((trip: { id: string }) => trip.id);
}

async function fetchPilgrimIdsOnTrips(tripIds: string[]): Promise<string[]> {
  if (tripIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from('trip_pilgrims')
    .select('pilgrim_id')
    .in('trip_id', tripIds);

  if (error) {
    throw new Error(`Database error: ${error.message}`);
  }

  return (data ?? []).map((tp: { pilgrim_id: string }) => tp.pilgrim_id);
}

async function filterAvailablePilgrims(
  allPilgrims: Pilgrim[],
  tripId: string,
  organizationId: string,
): Promise<Pilgrim[]> {
  const { data: targetTrip, error: targetTripError } = await supabase
    .from('trips')
    .select('start_date, end_date')
    .eq('id', tripId)
    .single();

  if (targetTripError || !targetTrip) {
    throw new Error('Target trip not found');
  }

  const overlappingTripIds = await fetchOverlappingTripIds({
    tripId,
    organizationId,
    targetStart: targetTrip.start_date,
    targetEnd: targetTrip.end_date,
  });

  const [pilgrimsOnTarget, pilgrimsOnOverlapping] = await Promise.all([
    fetchPilgrimIdsOnTrips([tripId]),
    fetchPilgrimIdsOnTrips(overlappingTripIds),
  ]);

  const excludedIds = new Set<string>([...pilgrimsOnTarget, ...pilgrimsOnOverlapping]);
  return allPilgrims.filter((pilgrim) => !excludedIds.has(pilgrim.id));
}

// eslint-disable-next-line max-lines-per-function -- will be split in phase 5E
async function fetchAndMapRelatedPilgrims(pilgrimId: string, bookingIds: string[]) {
  if (bookingIds.length === 0) {
    return [];
  }

  const { data: relatedPilgrimRecords, error: relatedError } = await supabase
    .from('booking_pilgrims')
    .select(
      `
      id,
      pilgrim_id,
      first_name,
      last_name,
      booking:bookings!inner(
        id,
        booking_number,
        booking_status,
        trip:trips!left(
          id,
          trip_name,
          start_date,
          end_date
        )
      ),
      pilgrim:pilgrims!left(
        id,
        first_name,
        last_name
      )
    `,
    )
    .in('booking_id', bookingIds)
    .neq('pilgrim_id', pilgrimId);

  if (relatedError) {
    throw new Error(`Database error: ${relatedError.message}`);
  }

  if (!relatedPilgrimRecords || relatedPilgrimRecords.length === 0) {
    return [];
  }

  const records = relatedPilgrimRecords as unknown as RelatedPilgrimBookingRecord[];
  const tripIds = [
    ...new Set(
      records.map((record) => record.booking?.trip?.id).filter((id): id is string => Boolean(id)),
    ),
  ];

  const storedRelationships = await fetchStoredRelationships(pilgrimId, tripIds);
  const relationshipMap = buildRelationshipMap(storedRelationships);

  const relationships = records.map((item) =>
    mapRelatedPilgrimRecord(item, relationshipMap, storedRelationships),
  );

  return relationships.sort((relA, relB) => (relA.reis ?? '').localeCompare(relB.reis ?? ''));
}

async function updateExistingRelationship(
  relationshipId: string,
  relationshipType: string,
): Promise<void> {
  const { error: updateError } = await supabase
    .from('pilgrim_relationships')
    .update({ relationship_type: relationshipType })
    .eq('id', relationshipId);

  if (updateError) {
    throw new Error(`Database error: ${updateError.message}`);
  }
}

async function createNewRelationship(params: PilgrimRelationshipParams): Promise<void> {
  const { pilgrimId, relatedPilgrimId, tripId, relationshipType } = params;

  const { error: insertError } = await supabase.from('pilgrim_relationships').insert({
    pilgrim_id: pilgrimId,
    related_pilgrim_id: relatedPilgrimId,
    trip_id: tripId,
    relationship_type: relationshipType,
  });

  if (insertError) {
    throw new Error(`Database error: ${insertError.message}`);
  }
}
