import {
  DEFAULT_BRANDING,
  DEFAULT_ORG_INFO,
  RIHLAAH_WEBSITE_URL,
} from '@/lib/utils/public-page-defaults';
import BookingNotFound from '@/components/public/BookingNotFound';

// The booking hosts rewrite every unrecognized path here with a 404 status (see
// middleware.ts) rather than bouncing the visitor to the app host, so this is
// what book.rihlaah.com itself answers with. There is no organization to brand
// it with — the way out is the Rihlaah website.
export default function BookIndexPage() {
  return (
    <BookingNotFound
      organization={{ ...DEFAULT_ORG_INFO, website: RIHLAAH_WEBSITE_URL }}
      branding={DEFAULT_BRANDING}
      showLanguageSwitcher
    />
  );
}
