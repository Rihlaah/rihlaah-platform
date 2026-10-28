import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { ProcessorMethodSettings } from '@/lib/utils/payment-provider-enablement';

// Every column isOnlinePaymentAvailable reads: without the Stripe ones a
// connected Stripe organization would look unconnected and offer nothing.
const PROCESSOR_METHOD_COLUMNS =
  'payment_processor, stripe_account_id, stripe_charges_enabled, mollie_profile_id, mollie_can_receive_payments, mollie_methods';

// Reads the organization columns filterMethodsForProcessor needs. A
// failed read returns null (no filtering): the checkout itself still
// validates the processor, so this only affects which radio rows render.
export async function fetchProcessorMethodSettings(
  organizationId: string,
): Promise<ProcessorMethodSettings | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select(PROCESSOR_METHOD_COLUMNS)
    .eq('id', organizationId)
    .maybeSingle();
  if (error) {
    console.error('[payments] processor settings lookup failed:', error.message);
    return null;
  }
  return (data as ProcessorMethodSettings | null) ?? null;
}
