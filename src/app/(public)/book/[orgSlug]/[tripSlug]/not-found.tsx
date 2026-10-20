import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';
import BookingNotFound from '@/components/public/BookingNotFound';

// Rendered with HTTP 404 when PublicBookingPage calls notFound(): unknown
// organization or trip, upper-case slugs, or a trip with booking switched off.
// A page that returns its own JSX would answer 200 (card #402).
export default function BookingPageNotFound() {
  return <BookingNotFound organization={DEFAULT_ORG_INFO} branding={DEFAULT_BRANDING} />;
}
