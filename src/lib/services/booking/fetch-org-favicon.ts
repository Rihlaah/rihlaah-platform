import 'server-only';

import { fetchOrgPageSettings } from '@/lib/services/booking/fetch-org-page-settings';

// Fail-open: a failed read or an org without a settings row keeps serving its
// pages with the platform's default icon instead of erroring. The read is the
// shared page-settings read (one select, cached for at most 60 s).
export async function fetchOrgFavicon(organizationId: string): Promise<string | null> {
  const settings = await fetchOrgPageSettings(organizationId);
  return settings?.faviconUrl ?? null;
}
