import { getSupabaseAdmin } from '@/lib/supabase/admin';

// An organisation's own mail sender (rihlaah-admin: organization_email_settings).
// The API key is decrypted by the database function; it never leaves the server.
export interface OrganizationSender {
  apiKey: string;
  fromAddress: string;
  fromName: string | null;
}

interface SenderRow {
  api_key: string;
  from_address: string;
  from_name: string | null;
}

/**
 * Null when the organisation sends through Rihlaah. A lookup error throws: falling back to Rihlaah
 * would send the organisation's mail from the wrong domain.
 */
export async function getOrganizationSender(
  organizationId: string,
): Promise<OrganizationSender | null> {
  const { data, error } = await getSupabaseAdmin().rpc('get_organization_email_sender', {
    p_organization_id: organizationId,
  });
  if (error) {
    throw new Error(`Organization sender lookup failed: ${error.message}`);
  }
  const row = (data as SenderRow[] | null)?.[0];
  if (!row) {
    return null;
  }
  return { apiKey: row.api_key, fromAddress: row.from_address, fromName: row.from_name };
}
