import { getSupabaseAdmin } from '@/lib/supabase/admin';

// --- Custom error classes ---

export class OrganizationNotFoundError extends Error {
  constructor(organizationId: string) {
    super(`Organization not found: ${organizationId}`);
    this.name = 'OrganizationNotFoundError';
  }
}

// --- Types ---

interface OrganizationRecord {
  id: string;
  company_name: string;
}

// --- Main service function ---

export async function getOrganizationById(organizationId: string): Promise<OrganizationRecord> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select('id, company_name')
    .eq('id', organizationId)
    .maybeSingle();

  if (error) {
    throw new OrganizationNotFoundError(organizationId);
  }

  if (!data) {
    throw new OrganizationNotFoundError(organizationId);
  }

  return data as OrganizationRecord;
}
