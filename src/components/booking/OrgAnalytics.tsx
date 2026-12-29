import Script from 'next/script';

import {
  type OrgAnalyticsConfig,
  resolveOrgAnalyticsMode,
} from '@/lib/analytics/org-analytics-mode';
import { gtagConsentBootstrap } from '@/lib/analytics/tag-consent';
import OrgMetaPixel from '@/components/booking/OrgMetaPixel';

// nonce: the per-request CSP nonce (readCspNonce). The inline loaders are
// blocked by the nonce-based script-src without it.
type OrgAnalyticsProps = OrgAnalyticsConfig & { nonce?: string };

function GtagLoader({ measurementId, nonce }: { measurementId: string; nonce?: string }) {
  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`}
        strategy="afterInteractive"
        nonce={nonce}
      />
      <Script id="org-ga-init" strategy="afterInteractive" nonce={nonce}>
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
${gtagConsentBootstrap()}
gtag('js', new Date());
gtag('config', '${measurementId}');`}
      </Script>
    </>
  );
}

// Google's canonical GTM bootstrap, preceded by the transport flag that tells
// trackGaEvent (src/lib/analytics/ga.ts) to push to the dataLayer instead of
// calling gtag(). No <noscript> iframe fallback: the booking page is a client
// app that does nothing without JavaScript, so a no-JS pageview is useless.
function GtmLoader({ containerId, nonce }: { containerId: string; nonce?: string }) {
  return (
    <Script id="org-gtm-init" strategy="afterInteractive" nonce={nonce}>
      {`window.__orgAnalyticsTransport='gtm';
${gtagConsentBootstrap()}
(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${containerId}');`}
    </Script>
  );
}

/**
 * Loads a single organization's own analytics and mirrors the public booking
 * funnel to it (see src/hooks/useBookingAnalytics.ts). Two modes, resolved
 * per organization by resolveOrgAnalyticsMode:
 *
 * - gtag mode (ga_measurement_id): loads gtag.js and configures the GA4
 *   property directly.
 * - GTM mode (gtm_container_id, wins when both are set): loads the
 *   organization's Google Tag Manager container. The container must carry the
 *   GA4 "Google tag" and the five event tags itself — see
 *   docs/analytics/gtm-container-passthrough.md for the agency setup.
 *
 * Multi-tenant: everything here is per request and per organization; nothing
 * is shared between organizations. Renders nothing when neither id is valid,
 * so a bad/missing value never breaks the booking page. No cookie_domain
 * override is set — the default `auto` value is required so the tag shares
 * eTLD+1 cookies across the organization's custom domain and the booking host.
 *
 * The organization's Meta pixel (meta_pixel_id) is loaded alongside, in either
 * mode, by OrgMetaPixel.
 *
 * Card #670: Consent Mode v2 starts denied on public pages and follows the
 * consent banner (src/lib/analytics/tag-consent.ts). In GTM mode the container's
 * non-Google tags must respect consent themselves. A build without PostHog has no
 * banner and no Consent Mode.
 */
export default function OrgAnalytics({ nonce, ...config }: OrgAnalyticsProps) {
  return (
    <>
      <OrgGoogleAnalytics config={config} nonce={nonce} />
      <OrgMetaPixel {...config} nonce={nonce} />
    </>
  );
}

function OrgGoogleAnalytics({ config, nonce }: { config: OrgAnalyticsConfig; nonce?: string }) {
  const resolved = resolveOrgAnalyticsMode(config);
  if (!resolved) {
    return null;
  }
  if (resolved.mode === 'gtm') {
    return <GtmLoader containerId={resolved.id} nonce={nonce} />;
  }
  return <GtagLoader measurementId={resolved.id} nonce={nonce} />;
}
