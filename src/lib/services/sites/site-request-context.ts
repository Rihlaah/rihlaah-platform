import type { SiteContext } from './site-auth';
import type { RequestBookingErrors } from '@/lib/services/booking/request-booking-errors';

// Card #756: what every site route receives from withSiteAuth, and nothing
// else: the site and organisation come from the key only.
export interface SiteRequestContext {
  site: SiteContext;
  /** The stored id of the key that made this call, never the key: limits that end with a key use it. */
  keyId: string;
  /** Answers in the language of the request (Accept-Language, then the organisation default). */
  errors: RequestBookingErrors;
  /** Visitor IP sent by the site server, or `site:<siteId>`; for rate limits only. */
  visitorIdentity: string;
}
