import { fetchOrgPageSettings } from '@/lib/services/booking/fetch-org-page-settings';
import { BASIC_CHECKOUT_TEMPLATE } from '@/lib/utils/checkout-templates';

// Fail-open: a failed read, a missing settings row or an empty template keeps
// serving the basic page instead of failing the request. Shared by every
// public booking page (success, cancel, the booking page itself) that needs to
// pick a custom checkout template for an organization. The read is the shared
// page-settings read (one select, cached for at most 60 s).
export async function fetchCheckoutTemplate(organizationId: string): Promise<string> {
  const settings = await fetchOrgPageSettings(organizationId);
  return settings?.checkoutTemplate ?? BASIC_CHECKOUT_TEMPLATE;
}
