import { readCommonEventParams } from './common-event-params';

// Meta pixel transport for the public booking funnel. OrgMetaPixel
// (src/components/booking/OrgMetaPixel.tsx) defines window.fbq for organizations
// with a meta_pixel_id; without it every call here is a no-op. Independent of
// the GA4 transport (GTM / gtag).

type MetaParams = Record<string, unknown>;

declare global {
  interface Window {
    fbq?: (
      command: 'track',
      eventName: string,
      params?: MetaParams,
      options?: { eventID: string },
    ) => void;
  }
}

export function trackMetaEvent(eventName: string, params?: MetaParams): void {
  if (typeof window === 'undefined' || typeof window.fbq !== 'function') {
    return;
  }
  window.fbq(
    'track',
    eventName,
    { ...readCommonEventParams(), ...params },
    { eventID: crypto.randomUUID() },
  );
}
