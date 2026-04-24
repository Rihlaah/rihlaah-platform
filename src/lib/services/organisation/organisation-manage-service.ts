import { getSupabaseAdmin } from '@/lib/supabase/admin';

// --- Custom error classes ---

export class OrganisationNotFoundError extends Error {
  constructor(organisatieId: string) {
    super(`Organisatie not found: ${organisatieId}`);
    this.name = 'OrganisationNotFoundError';
  }
}

// --- Types ---

interface OrganisatieRecord {
  id: string;
  bedrijfsnaam: string;
}

// --- Main service function ---

export async function getOrganisatieById(organisatieId: string): Promise<OrganisatieRecord> {
  const { data, error } = await getSupabaseAdmin()
    .from('organisaties')
    .select('id, bedrijfsnaam')
    .eq('id', organisatieId)
    .maybeSingle();

  if (error) {
    throw new OrganisationNotFoundError(organisatieId);
  }

  if (!data) {
    throw new OrganisationNotFoundError(organisatieId);
  }

  return data as OrganisatieRecord;
}
