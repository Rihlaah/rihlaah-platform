// Thin gtag wrapper for the public booking funnel. Event names mirror the
// demo site's mapping (view_item / begin_checkout / add_payment_info /
// purchase) so both booking arms of the analytics rollout report into the
// same GA4 property shape. No-ops unless OrgAnalytics has already loaded
// gtag.js for this organization (see src/components/booking/OrgAnalytics.tsx).

type GtagParams = Record<string, unknown>;

declare global {
  interface Window {
    gtag?: (command: 'event', eventName: string, params?: GtagParams) => void;
  }
}

export function trackGaEvent(eventName: string, params?: GtagParams): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') {
    return;
  }
  window.gtag('event', eventName, params);
}
