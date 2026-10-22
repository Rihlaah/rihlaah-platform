import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { ProcessorMethodSettings } from '@/lib/utils/payment-provider-enablement';

// Reads the organization columns filterMethodsForProcessor needs. A
// failed read returns null (no filtering): the checkout itself still
// validates the processor, so this only affects which radio rows render.
export async function fetchProcessorMethodSettings(
  organizationId: string,
): Promise<ProcessorMethodSettings | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select('payment_processor, mollie_profile_id, mollie_methods')
    .eq('id', organizationId)
    .maybeSingle();
  if (error) {
    console.error('[payments] processor settings lookup failed:', error.message);
    return null;
  }
  return (data as ProcessorMethodSettings | null) ?? null;
}
