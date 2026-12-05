import { createElement } from 'react';
import { headers } from 'next/headers';

import { resolveBookingNotFoundBranding } from '@/lib/services/booking/booking-not-found-context';
import { BOOKING_ORG_SLUG_HEADER } from '@/lib/services/booking/booking-org-slug-header';
import { resolveCustomNotFoundTemplate } from '@/components/booking/templates/TemplateRegistry';
import BookingNotFound from '@/components/public/BookingNotFound';

// Unknown, unpublished or module-less season: answered with HTTP 404 inside the
// organization's own look (the checkout template's 404, or its branding). The
// organization slug comes from the request header the proxy sets; an unknown
// organization gets the neutral Rihlaah page, so nothing is revealed.
export default async function HajjNotFound() {
  const requestHeaders = await headers();
  const { organization, branding, isActiveOrganization, checkoutTemplate, templateOrg } =
    await resolveBookingNotFoundBranding(requestHeaders.get(BOOKING_ORG_SLUG_HEADER));
  const CustomNotFound = isActiveOrganization
    ? resolveCustomNotFoundTemplate(checkoutTemplate)
    : null;
  if (CustomNotFound) {
    return createElement(CustomNotFound, { org: templateOrg });
  }
  return <BookingNotFound organization={organization} branding={branding} />;
}
