import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { Metadata } from 'next';

/** A page behind a mailed link shows passport details: never indexed, never sent as a referrer. */
export const PRIVATE_LINK_METADATA: Metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

async function findCompanyName(organizationId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('organizations')
    .select('company_name')
    .eq('id', organizationId)
    .maybeSingle();
  return (data as { company_name: string | null } | null)?.company_name?.trim() || null;
}

/**
 * Card #838: the browser tab of such a page names the company of the link. Without a known company
 * the title of the root layout ("Rihlaah") stays, also when the lookup fails.
 */
export async function privateLinkMetadata(
  organizationOfLink: () => Promise<string | null | undefined>,
): Promise<Metadata> {
  try {
    const organizationId = await organizationOfLink();
    const title = organizationId ? await findCompanyName(organizationId) : null;
    return title ? { ...PRIVATE_LINK_METADATA, title } : PRIVATE_LINK_METADATA;
  } catch {
    return PRIVATE_LINK_METADATA;
  }
}
