import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Queried separately from every other organization_booking_settings select
// (mirrors the checkout_template fail-open pattern in PublicBookingPage.tsx)
// so environments where the ga_measurement_id migration has not landed yet
// keep serving the page — just without a GA tag — instead of erroring.
export async function fetchOrgGaMeasurementId(organizationId: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('organization_booking_settings')
    .select('ga_measurement_id')
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (error || !data) {
    return null;
  }
  return (data as { ga_measurement_id?: string | null }).ga_measurement_id ?? null;
}
