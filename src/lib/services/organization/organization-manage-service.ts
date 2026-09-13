import { getSupabaseAdmin } from '@/lib/supabase/admin';

// --- Custom error classes ---

export class OrganizationNotFoundError extends Error {
  constructor(organizationId: string) {
    super(`Organization not found: ${organizationId}`);
    this.name = 'OrganizationNotFoundError';
  }
}

export class OrganizationDeleteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OrganizationDeleteError';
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

// Deletes the organization row. FK constraints cascade the delete to users,
// guides, pilgrims, trips, subscriptions, discount codes, etc., so child rows
// are never removed by hand here.
export async function deleteOrganization(organizationId: string): Promise<void> {
  // Surface a missing organization as OrganizationNotFoundError (→ 404) before
  // attempting the delete.
  await getOrganizationById(organizationId);

  const { error } = await getSupabaseAdmin()
    .from('organizations')
    .delete()
    .eq('id', organizationId);

  if (error) {
    throw new OrganizationDeleteError('Failed to delete organization');
  }
}
