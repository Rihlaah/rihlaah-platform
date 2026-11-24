// Decides which analytics loader the public booking funnel uses for one
// organization. Kept pure (no I/O, no React) so the precedence and the id
// validation can be unit-tested and shared by the server fetch and the
// client loader alike.

export interface OrgAnalyticsConfig {
  gaMeasurementId: string | null;
  gtmContainerId: string | null;
  // Meta pixel id (organization_booking_settings.meta_pixel_id). Independent
  // of the GTM/gtag mode; optional so callers that predate it keep compiling.
  metaPixelId?: string | null;
}

export type OrgAnalyticsMode = { mode: 'gtm'; id: string } | { mode: 'gtag'; id: string };

// Strict format checks: both ids are customer-supplied
// (organization_booking_settings.gtm_container_id / ga_measurement_id) and are
// interpolated directly into inline <script> content by OrgAnalytics, so
// anything that isn't a plain id must be dropped. This is the XSS
// defense-in-depth layer even though the DB columns are already constrained
// to these patterns.
const GTM_CONTAINER_ID_PATTERN = /^GTM-[A-Z0-9]{4,12}$/;
const MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{6,14}$/;

function isValidId(id: string | null, pattern: RegExp): id is string {
  return id !== null && pattern.test(id);
}

/**
 * GTM wins when both ids are set: a GTM container owns the GA4 config, so
 * loading gtag.js next to it would double count every event. A malformed id
 * is treated as unset, falling through to the other mode (or to null).
 */
export function resolveOrgAnalyticsMode(config: OrgAnalyticsConfig): OrgAnalyticsMode | null {
  if (isValidId(config.gtmContainerId, GTM_CONTAINER_ID_PATTERN)) {
    return { mode: 'gtm', id: config.gtmContainerId };
  }
  if (isValidId(config.gaMeasurementId, MEASUREMENT_ID_PATTERN)) {
    return { mode: 'gtag', id: config.gaMeasurementId };
  }
  return null;
}

const META_PIXEL_ID_PATTERN = /^[0-9]{10,20}$/;

/** The org's Meta pixel id, or null when unset or malformed (it is interpolated into an inline script). */
export function resolveMetaPixelId(config: OrgAnalyticsConfig): string | null {
  const id = config.metaPixelId ?? null;
  return isValidId(id, META_PIXEL_ID_PATTERN) ? id : null;
}
