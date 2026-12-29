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
| `add_to_cart` | Step 1 completed | `ecommerce.currency`, `ecommerce.value` (booking total), `ecommerce.items[]` |
| `begin_checkout` | Step 1 completed (persons / rooms / extras chosen) | `ecommerce.currency`, `ecommerce.value` (booking total), `ecommerce.items[]` |
| `add_payment_info` | Payment method chosen | `ecommerce.currency`, `ecommerce.value`, `ecommerce.payment_type` (`ideal`, `card`, …) |
| `purchase_attempt` | Customer is sent to the payment provider (custom event, not ecommerce) | top-level `currency`, `value` |
| `purchase` | Paid/confirmed booking success page (once per booking); attributed to checkout | `ecommerce.transaction_id` (booking number), `ecommerce.currency`, `ecommerce.value` (order total), `ecommerce.items[]`, top-level `page_location`, `page_path`, `page_title`, `event_url` |

Item `item_id` is the trip slug, `item_name` is the trip name and `quantity` is 1. The
`item_category` is the labelled trip text `GA4 categorie`, otherwise `Maand`, otherwise the
start-date month in Dutch. `item_category2` is the `Pakket` text and is omitted when empty.
View items use the from-price; cart and purchase item prices use the booking total. Purchase
value and Meta Purchase use the **order total**, even when only a deposit was paid.

Example of what the page pushes for a completed booking:

```js
dataLayer.push({ ecommerce: null });
dataLayer.push({
  event: 'purchase',
  page_location: 'https://celebrityhajj.nl/product/umrah/',
  page_path: '/product/umrah/',
  page_title: 'Umrah - Celebrity Hajj',
  event_url: 'celebrityhajj.nl/product/umrah/',
  ecommerce: {
    event_category: 'ecommerce',
    transaction_id: 'RH-1001',
    currency: 'EUR',
    value: 1825,
    items: [{ item_id: 'umrah', item_name: 'Umrah', quantity: 1, price: 1825, item_category: 'Ramadan', item_category2: 'Budget' }],
  },
});
```

### What the container needs

- The GA4 **Google tag** (your `G-` ID) firing on All Pages.
- Six triggers of type *Custom Event*, one per event name above.
- GA4 event tags for `view_item`, `add_to_cart`, `begin_checkout`, `add_payment_info` and `purchase` with
  **"Send ecommerce data" enabled, source "Data Layer"**, and a GA4 event tag for
  `purchase_attempt` with event parameters `value` and `currency` (Data Layer Variables, v2).
- On the purchase tag explicitly map data layer variables `page_location`, `page_path`,
  `page_title`, and `event_url` to GA4 event parameters of the same name; they are top-level,
  not inside `ecommerce`. The downloadable container must be configured with these mappings
  after import. The GA4 event-level `page_location` applies to the purchase hit only; the
  success page's ordinary page_view remains unchanged.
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

The checkout stores its browser URL and title in sessionStorage after creating the booking;
the success page reads the entry for that booking (or the matching last-checkout backup).
When unavailable it uses the canonical trip booking URL and trip title, never the success URL.
Storage is origin-scoped: the checkout and success page must share an origin, including behind
a reverse proxy, for the original proxy URL to be available. If the payment return is on a
different origin, or a different browser/device is used, only the canonical fallback is available.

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
