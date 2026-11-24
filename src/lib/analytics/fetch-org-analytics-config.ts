import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { OrgAnalyticsConfig } from './org-analytics-mode';

type AnalyticsColumn = 'ga_measurement_id' | 'gtm_container_id' | 'meta_pixel_id';

// One single-column query per id, queried separately from every other
// organization_booking_settings select (mirrors the checkout_template
// fail-open pattern in PublicBookingPage.tsx). Each fails open to null on its
// own, so an environment where only one of the two migrations has landed
// still serves the other mode — and one where neither has landed keeps
// serving the page without any tag — instead of erroring.
async function fetchAnalyticsColumn(
  organizationId: string,
  column: AnalyticsColumn,
): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organization_booking_settings')
    .select(column)
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (error || !data) {
    return null;
  }
  return (data as Partial<Record<AnalyticsColumn, string | null>>)[column] ?? null;
}

export async function fetchOrgAnalyticsConfig(organizationId: string): Promise<OrgAnalyticsConfig> {
  const [gaMeasurementId, gtmContainerId, metaPixelId] = await Promise.all([
    fetchAnalyticsColumn(organizationId, 'ga_measurement_id'),
    fetchAnalyticsColumn(organizationId, 'gtm_container_id'),
    fetchAnalyticsColumn(organizationId, 'meta_pixel_id'),
  ]);
  return { gaMeasurementId, gtmContainerId, metaPixelId };
}
