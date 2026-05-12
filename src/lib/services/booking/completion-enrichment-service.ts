import {
  findOrCreateAuthUser,
  PilgrimCreationError,
  upsertPublicUser,
} from '@/lib/services/pilgrim/pilgrim-creation-service';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface RawPilgrim {
  booking_pilgrim_id: string;
  email?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  medical_conditions?: string[] | string | null;
  wheelchair_usage?: boolean;
  preferred_roomtype?: string | null;
  assignedRoom?: string | null;
  [key: string]: unknown;
}

export interface EnrichedPilgrim extends RawPilgrim {
  auth_user_id: string | null;
}

interface EnrichPilgrimsParams {
  pilgrims: RawPilgrim[];
  organizationId: string;
}

// ---------------------------------------------------------------------------
// Single-pilgrim enrichment
// ---------------------------------------------------------------------------

function normalizeMedicalConditions(
  value: string[] | string | null | undefined,
): string[] | string | null {
  if (Array.isArray(value)) {
    return value;
  }
  if (value) {
    return value;
  }
  return null;
}

async function enrichPilgrimWithEmail(
  pilgrim: RawPilgrim,
  email: string,
  organizationId: string,
): Promise<EnrichedPilgrim> {
  const authUserId = await findOrCreateAuthUser(email);

  await upsertPublicUser({
    authUserId,
    organizationId,
    email,
    firstName: pilgrim.first_name?.trim() ?? null,
    lastName: pilgrim.last_name?.trim() ?? null,
  });

  return {
    ...pilgrim,
    auth_user_id: authUserId,
    medical_conditions: normalizeMedicalConditions(pilgrim.medical_conditions),
    wheelchair_usage: Boolean(pilgrim.wheelchair_usage || false),
  };
}

function enrichPilgrimWithoutEmail(pilgrim: RawPilgrim): EnrichedPilgrim {
  return {
    ...pilgrim,
    auth_user_id: null,
    email: null,
    medical_conditions: normalizeMedicalConditions(pilgrim.medical_conditions),
    wheelchair_usage: Boolean(pilgrim.wheelchair_usage || false),
  };
}

async function enrichSinglePilgrim(
  pilgrim: RawPilgrim,
  organizationId: string,
): Promise<EnrichedPilgrim> {
  const email = pilgrim.email?.trim() || null;

  if (!email) {
    return enrichPilgrimWithoutEmail(pilgrim);
  }

  try {
    return await enrichPilgrimWithEmail(pilgrim, email, organizationId);
  } catch (error) {
    if (error instanceof PilgrimCreationError) {
      throw new Error(`Failed to create user account for ${email}: ${error.message}`, {
        cause: error,
      });
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Enrich pilgrims with auth user IDs and normalized fields.
 * For each pilgrim with an email: find/create auth user + upsert public user.
 */
export async function enrichPilgrims(params: EnrichPilgrimsParams): Promise<EnrichedPilgrim[]> {
  return Promise.all(
    params.pilgrims.map((pilgrim) => enrichSinglePilgrim(pilgrim, params.organizationId)),
  );
}
