import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { BASIC_CHECKOUT_TEMPLATE } from '@/lib/utils/checkout-templates';

// Shared by the live public booking page and the post-payment result pages
// (booking-success / booking-failed, cards #269/#270): which custom checkout
// template an organization has selected, if any. Queried separately from the
// rest of an org's booking settings so an environment where the
// checkout_template migration hasn't landed yet (missing column, or no
// settings row at all) still fails open to the basic template.
export async function fetchCheckoutTemplate(organizationId: string): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('organization_booking_settings')
    .select('checkout_template')
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (error || !data) {
    return BASIC_CHECKOUT_TEMPLATE;
  }
  return (
    (data as { checkout_template?: string | null }).checkout_template ?? BASIC_CHECKOUT_TEMPLATE
  );
}
