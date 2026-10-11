import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { BASIC_CHECKOUT_TEMPLATE } from '@/lib/utils/checkout-templates';

interface CheckoutTemplateRow {
  checkout_template?: string | null;
}

// Queried separately from each page's main settings select so an environment
// where the checkout_template migration has not landed yet keeps serving the
// basic page instead of failing the whole request. Shared by every public
// booking page (success, cancel, the booking page itself) that needs to pick
// a custom checkout template for an organization.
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

  return (data as CheckoutTemplateRow).checkout_template ?? BASIC_CHECKOUT_TEMPLATE;
}
