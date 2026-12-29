// Analytics transport for the public booking funnel. Event names mirror the
// demo site's mapping (view_item / begin_checkout / add_payment_info /
// purchase) so both booking arms of the analytics rollout report into the
// same GA4 property shape. Which transport is used depends on what
// OrgAnalytics (src/components/booking/OrgAnalytics.tsx) loaded for this
// organization:
//
// - GTM mode: OrgAnalytics sets window.__orgAnalyticsTransport = 'gtm' and
//   events are pushed to window.dataLayer for the org's GTM container.
// - gtag mode: OrgAnalytics defines window.gtag and events go through it.
// - Neither: every call is a no-op.
//
// Event names and params are identical in both modes so both measure the
// same things. Every event also carries the common params (see
// ./common-event-params.ts) that Celebrity Hajj's PixelYourSite sends.

import { readCommonEventParams } from './common-event-params';

type GtagParams = Record<string, unknown>;

declare global {
  interface Window {
    gtag?: (command: 'event', eventName: string, params?: GtagParams) => void;
    dataLayer?: unknown[];
    __orgAnalyticsTransport?: 'gtm';
  }
}

// GA4's recommended ecommerce events. In GTM mode these carry their params
// under an `ecommerce` key, per Google's GA4-ecommerce dataLayer contract.
export const GA4_ECOMMERCE_EVENTS: ReadonlySet<string> = new Set([
  'view_item',
  'add_to_cart',
  'begin_checkout',
  'add_payment_info',
  'purchase',
]);

// Pushing before gtm.js has loaded is fine: the dataLayer is a plain queue
// that GTM replays once the container boots.
// The common params (page_title, user_role, ...) sit next to `ecommerce`, not
// inside it: they describe the page, not the cart.
function pushGtmEvent(eventName: string, params?: GtagParams): void {
  const common = readCommonEventParams();
  const dataLayer = (window.dataLayer = window.dataLayer || []);
  if (GA4_ECOMMERCE_EVENTS.has(eventName)) {
    // Clear the previous ecommerce object so GTM's recursive dataLayer merge
    // can't leak items/value from an earlier event into this one.
    dataLayer.push({ ecommerce: null });
    const { page_location, page_path, page_title, event_url, ...ecommerce } = params ?? {};
    const page = Object.fromEntries(
      Object.entries({ page_location, page_path, page_title, event_url }).filter(
        ([, value]) => value !== undefined,
      ),
    );
    dataLayer.push({
      event: eventName,
      ecommerce: params ? ecommerce : undefined,
      ...common,
      ...page,
    });
    return;
  }
  dataLayer.push({ event: eventName, ...common, ...params });
}

export function trackGaEvent(eventName: string, params?: GtagParams): void {
  if (typeof window === 'undefined') {
    return;
  }
  if (window.__orgAnalyticsTransport === 'gtm') {
    pushGtmEvent(eventName, params);
    return;
  }
  if (typeof window.gtag === 'function') {
    window.gtag('event', eventName, { ...readCommonEventParams(), ...params });
  }
}
