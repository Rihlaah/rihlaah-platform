import Script from 'next/script';

// Strict format check: the id is interpolated into script content below, so
// anything that isn't a plain GA4 measurement id must be dropped. gaId is
// customer-supplied (organization_booking_settings.ga_measurement_id) and
// lands directly in an inline <script> — this is the XSS defense-in-depth
// layer even though the DB column is already constrained to this pattern.
const MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{6,14}$/;

interface OrgAnalyticsProps {
  gaId: string;
}

/**
 * Loads gtag.js for a single organization's GA4 measurement id and mirrors
 * the public booking funnel to it (see src/hooks/useBookingAnalytics.ts).
 * Renders nothing when gaId is malformed, so a bad/missing value never
 * breaks the booking page. No cookie_domain override is set — the default
 * `auto` value is required so the tag shares eTLD+1 cookies across the
 * organization's custom domain and the booking host.
 *
 * No Consent Mode in this iteration — parity with the demo site. A consent
 * banner + Consent Mode v2 is a documented follow-up before GA is enabled
 * for a real customer.
 */
export default function OrgAnalytics({ gaId }: OrgAnalyticsProps) {
  if (!MEASUREMENT_ID_PATTERN.test(gaId)) {
    return null;
  }
  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
        strategy="afterInteractive"
      />
      <Script id="org-ga-init" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${gaId}');`}
      </Script>
    </>
  );
}
