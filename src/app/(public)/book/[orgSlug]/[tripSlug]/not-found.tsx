import { resolveBookingNotFoundBranding } from '@/lib/services/booking/booking-not-found-context';
import BookingNotFound from '@/components/public/BookingNotFound';

// Rendered with HTTP 404 when PublicBookingPage calls notFound(). An unknown
// trip of an existing active organization keeps that organization's branding;
// an unknown or inactive organization gets the neutral Rihlaah page.
// A page that returns its own JSX would answer 200 (card #402).
export default async function BookingPageNotFound() {
  const { organization, branding } = await resolveBookingNotFoundBranding();
  return <BookingNotFound organization={organization} branding={branding} />;
}
