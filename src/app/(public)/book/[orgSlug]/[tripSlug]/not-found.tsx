import { headers } from 'next/headers';

import { resolveBookingNotFoundBranding } from '@/lib/services/booking/booking-not-found-context';
import { BOOKING_ORG_SLUG_HEADER } from '@/lib/services/booking/booking-org-slug-header';
import BookingNotFound from '@/components/public/BookingNotFound';

// Rendered with HTTP 404 when PublicBookingPage calls notFound(). An unknown
// trip of an existing active organization keeps that organization's branding;
// an unknown or inactive organization gets the neutral Rihlaah page.
// A page that returns its own JSX would answer 200 (card #402).
export default async function BookingPageNotFound() {
  const { organization, branding } = await resolveBookingNotFoundBranding(
    (await headers()).get(BOOKING_ORG_SLUG_HEADER),
  );
  return <BookingNotFound organization={organization} branding={branding} />;
}
