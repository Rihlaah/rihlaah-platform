import Script from 'next/script';

import { type OrgAnalyticsConfig, resolveMetaPixelId } from '@/lib/analytics/org-analytics-mode';
import { metaConsentBootstrap } from '@/lib/analytics/tag-consent';

type OrgMetaPixelProps = OrgAnalyticsConfig & { nonce?: string };

// Meta's canonical fbevents.js bootstrap, then init and the PageView. The
// PageView carries the same common params and a fresh eventID like every
// other event (see src/lib/analytics/meta.ts), mirroring PixelYourSite.
function buildPixelBootstrap(pixelId: string): string {
  return `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
${metaConsentBootstrap()}
fbq('init','${pixelId}');
fbq('track','PageView',{page_title:document.title,event_url:location.host+location.pathname,user_role:'guest',post_type:'product',plugin:'Rihlaah'},{eventID:crypto.randomUUID()});`;
}

/**
 * Loads the organization's Meta pixel (organization_booking_settings
 * .meta_pixel_id). Independent of the GA4 mode (gtag / GTM) and rendered by
 * OrgAnalytics, so it appears on the trip, success and cancel pages. Renders
 * nothing without a valid id; the id is validated before it reaches the inline
 * script.
 */
export default function OrgMetaPixel({ nonce, ...config }: OrgMetaPixelProps) {
  const pixelId = resolveMetaPixelId(config);
  if (!pixelId) {
    return null;
  }
  return (
    <Script id="org-meta-pixel-init" strategy="afterInteractive" nonce={nonce}>
      {buildPixelBootstrap(pixelId)}
    </Script>
  );
}
