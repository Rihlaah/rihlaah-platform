import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

import { orgScopedBookingResultPath } from '@/lib/utils/booking-domain-utils';

// Sends a booking result page reached on its bare /booking/... form (cash
// bookings, Stripe sessions created before card #193) to the canonical
// org-scoped URL on the shared booking hosts. A no-op everywhere else — see
// orgScopedBookingResultPath for the exact rules.
export async function redirectToOrgScopedResultUrl(
  page: 'success' | 'cancel',
  orgSlug: string | null,
  params: Record<string, string | string[] | undefined>,
): Promise<void> {
  const scopedPath = orgScopedBookingResultPath({
    host: (await headers()).get('host'),
    orgSlug,
    page,
    params,
  });

  if (scopedPath) {
    redirect(scopedPath);
  }
}
