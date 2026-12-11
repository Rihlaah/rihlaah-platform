import 'server-only';

import { fetchOrgPageSettings } from '@/lib/services/booking/fetch-org-page-settings';

import type { OrgAnalyticsConfig } from './org-analytics-mode';

// Fail-open: a failed read or an org without a settings row serves the page
// without any tag instead of erroring. The read is the shared page-settings
// read (one select, cached for at most 60 s).
export async function fetchOrgAnalyticsConfig(organizationId: string): Promise<OrgAnalyticsConfig> {
  const settings = await fetchOrgPageSettings(organizationId);
  return {
    gaMeasurementId: settings?.gaMeasurementId ?? null,
    gtmContainerId: settings?.gtmContainerId ?? null,
    metaPixelId: settings?.metaPixelId ?? null,
  };
}
