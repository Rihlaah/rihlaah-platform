import { assertOrgMembership } from '@/lib/services/trip/trip-auth-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { GuideNotFoundError } from './guide-manage-service';

/** Throws unless the caller may manage this guide's organization. */
export async function assertGuideOrgAccess(guideId: string): Promise<void> {
  const { data } = await getSupabaseAdmin()
    .from('guides')
    .select('organization_id')
    .eq('id', guideId)
    .maybeSingle();

  if (!data || !data.organization_id) {
    throw new GuideNotFoundError(guideId);
  }
  await assertOrgMembership(data.organization_id);
}
