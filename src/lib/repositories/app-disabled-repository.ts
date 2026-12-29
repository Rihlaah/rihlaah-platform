import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { isFunctionMissing } from '@/lib/supabase/missing-function';

// Card #819: whether the company's own app is disabled (service role only).

const FUNCTION = 'organization_app_disabled';

/** Null: the backend cannot disable an app yet. Throws on any other failure. */
export async function readOrganizationAppDisabled(organizationId: string): Promise<boolean | null> {
  const { data, error } = await getSupabaseAdmin().rpc(FUNCTION, {
    p_organization_id: organizationId,
  });
  if (isFunctionMissing(error, FUNCTION)) {
    return null;
  }
  if (error) {
    throw new Error(`Failed to read the app state: ${error.message}`);
  }
  return Boolean(data);
}
