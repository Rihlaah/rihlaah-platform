# GTM container passthrough (booking funnel → the organization's own analytics)

Instead of a bare GA4 measurement ID, an organization can give Rihlaah a Google Tag Manager
container ID. The Rihlaah booking page then loads that container and pushes the funnel events
below to `window.dataLayer`, following Google's GA4 ecommerce dataLayer contract. The
organization's own website loads the same container, so one container sees the whole journey
and the agency can manage goals and extra tracking scripts in one place.

---

## Part 1 — For the organization's agency

### dataLayer event contract

Every ecommerce event is preceded by `dataLayer.push({ ecommerce: null })` so a previous
event's items/value can never leak into the next one.

| Event | When it fires | Fields |
|---|---|---|
| `view_item` | Trip booking page opens (once per page load) | `ecommerce.currency` (`EUR`), `ecommerce.items[]` (`item_id` = trip slug, `item_name` = trip name) |
| `begin_checkout` | Step 1 completed (persons / rooms / extras chosen) | `ecommerce.currency`, `ecommerce.value` (booking total), `ecommerce.items[]` |
| `add_payment_info` | Payment method chosen | `ecommerce.currency`, `ecommerce.value`, `ecommerce.payment_type` (`ideal`, `card`, …) |
| `purchase_attempt` | Customer is sent to the payment provider (custom event, not ecommerce) | top-level `currency`, `value` |
| `purchase` | Booking success page (once per booking) | `ecommerce.transaction_id` (booking id), `ecommerce.currency`, `ecommerce.value`, `ecommerce.items[]` |

Example of what the page pushes for a completed booking:

```js
dataLayer.push({ ecommerce: null });
dataLayer.push({
  event: 'purchase',
  ecommerce: {
    transaction_id: '0f3c…',
    currency: 'EUR',
    value: 1825,
    items: [{ item_id: 'umrah-september-tm-4-oktober', item_name: 'Umrah september t/m oktober' }],
  },
});
```

### What the container needs

- The GA4 **Google tag** (your `G-` ID) firing on All Pages.
- Five triggers of type *Custom Event*, one per event name above.
- GA4 event tags for `view_item`, `begin_checkout`, `add_payment_info` and `purchase` with
  **"Send ecommerce data" enabled, source "Data Layer"**, and a GA4 event tag for
  `purchase_attempt` with event parameters `value` and `currency` (Data Layer Variables, v2).
- Fastest route: import [`booking-funnel-container.json`](./booking-funnel-container.json)
  (Admin → Import Container → merge into a new workspace), then edit the Constant variable
  `GA4 Measurement ID`. It ships with the placeholder `G-XXXXXXXXXX`, which you must
  replace with your own GA4 measurement ID.

### Same container on both sites

Your website and the Rihlaah booking page (on a subdomain of your domain, or on
`book.rihlaah.com` with the GA4 cross-domain list configured) must both load the same
`GTM-` container. Do not set a hardcoded `cookie_domain` in the Google tag; the default
`auto` shares the `_ga` cookie on the registrable domain.

### Verifying

1. GTM → Preview (Tag Assistant): enter the booking page URL and walk the funnel. Each event
   appears in the left timeline and the matching GA4 tag shows under "Tags Fired".
2. GA4 → Admin → DebugView: the five events arrive with their parameters (`items`, `value`,
   `currency`, `transaction_id`).
3. The `purchase` hit carries the same client id and session id as the hits on your own site.

### Content Security Policy

The booking page runs a strict CSP. Tags inside the container may load scripts only from
`www.googletagmanager.com` (GA4 hits go to `*.google-analytics.com`). Any other vendor script
(Meta pixel, Google Ads conversion scripts from other hosts, Hotjar, …) is blocked by the
browser unless Rihlaah allow-lists that host first — **ask Rihlaah before adding one**. The
GTM `<noscript>` iframe is intentionally not rendered (the booking page needs JavaScript).

---

## Part 2 — For Rihlaah engineers

### Switching an organization on

- Column: `organization_booking_settings.gtm_container_id` (nullable = off), CHECK-constrained
  to `^GTM-[A-Z0-9]{4,12}$`. The value is interpolated into inline script content, so it is
  re-validated at render time (`resolveOrgAnalyticsMode`).
- Set via the edge function: `PATCH organizer-settings-booking` with
  `{"gtm_container_id":"GTM-XXXXXXX"}` (`null` clears it). There is no dashboard field yet,
  same as for `ga_measurement_id`.
- Precedence: **GTM wins over `ga_measurement_id`**. Only one loader ever renders; loading
  gtag.js next to a container that carries its own Google tag would double count. With
  neither set, nothing loads.

### Files

- `src/lib/analytics/org-analytics-mode.ts` — pure `resolveOrgAnalyticsMode(config)` →
  `{ mode: 'gtm', id }`, `{ mode: 'gtag', id }` or `null`; owns both id patterns.
- `src/lib/analytics/fetch-org-analytics-config.ts` — two independent, fail-open single-column
  queries, so an environment where only one migration has landed still serves the other mode.
- `src/components/booking/OrgAnalytics.tsx` — server component rendered per request on the
  booking page and the success page (never in the root layout, so one org's container can
  never load on another org's page). GTM mode emits Google's canonical bootstrap and sets
  `window.__orgAnalyticsTransport = 'gtm'`.
- `src/lib/analytics/ga.ts` — `trackGaEvent(name, params)` routes to `dataLayer.push` in GTM
  mode (ecommerce wrapper + `ecommerce: null` reset for the four GA4 ecommerce events) or to
  `gtag('event', …)` in gtag mode. Event names and params are identical in both modes.
- `src/lib/analytics/ga-event-mapping.ts` — internal event → GA4 event mapping (unchanged).
- `src/app/(public)/booking/success/BookingSuccessTracker.tsx` — fires `purchase`
  (sessionStorage dedup per booking id).

`<OrgAnalytics>` must stay rendered *before* the booking tree / `BookingSuccessTracker`: its
`next/script` effect runs first in React's effect order, so the transport flag (or `gtag`) is in
place when the `view_item` / `purchase` mount effects fire.

### CSP

- `script-src`, `connect-src`, `img-src` keep the existing `googletagmanager.com` and
  `google-analytics.com` hosts; gtm.js and the gtag.js it loads are both on
  `www.googletagmanager.com`.
- `frame-src` additionally allows `https://www.googletagmanager.com` for the Preview / Tag
  Assistant debug badge.
- No `'strict-dynamic'`: GTM-injected scripts are allowed by host, not by trust propagation.
  Allow-listing a vendor host is a deliberate decision per vendor.

### Caveat — no Consent Mode yet

There is no Consent Mode / consent banner in this iteration (parity with the demo site). A
consent banner plus Consent Mode v2 (defaults denied before the container loads) **must land
before a real customer organization is enabled** (AVG / Telecommunicatiewet). Until then only
the demo organization may be switched on.
