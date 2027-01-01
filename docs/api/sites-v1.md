# Site API v1 (`/api/sites/v1`)

Server-to-server API for client websites (card #756). A client site's **server** calls it with a secret site key;
the browser never talks to it and never sees the key. This file is the exact contract the client sites code
against. Hajj endpoints follow in a later slice.

Source: `src/app/api/sites/v1/**`, services in `src/lib/services/sites/`, schemas in
`src/lib/validations/sites-v1.schema.ts` (requests) and `src/lib/validations/sites-v1-response.schema.ts`
(responses).

## 1. General rules

### Headers

| Header | Where | Meaning |
|---|---|---|
| `Authorization: Bearer rsk_…` | every call, required | The site key: `rsk_` + 43 base64url characters (`^rsk_[A-Za-z0-9_-]{43}$`). The scheme word is case-insensitive. |
| `X-Rihlaah-Visitor-IP: <ip>` | every call, recommended; **required** on `/account/*` (§21) | The visitor's IP (IPv4 or IPv6), taken by the site server from its hosting platform's trusted header. Only used for rate limits, and only after the key is valid; an address counts in one spelling, however it is written. Missing or not an IP: the site's own counter (`site:<siteId>`) is used. |
| `Accept-Language` | optional | Language of the `error` sentences of booking codes: `nl`, `en`, `ar`, …; else the organisation's `default_locale`; else Dutch. |
| `Idempotency-Key: <uuid>` | `POST /bookings`, recommended | A retry with the same key after a lost answer returns the same booking instead of a second one. Not a UUID: ignored. |
| `Content-Type: application/json` | every `POST` | Bodies are JSON. |

- No cookies are read or set. No CORS headers are sent. Every answer carries `Cache-Control: no-store`.
- **The organisation always comes from the key.** No endpoint accepts an organisation id or slug. Every slug or id in
  a request is looked up inside the key's organisation; anything outside it reads exactly like an unknown id:
  `404 NOT_FOUND`.
- Request bodies are **strict**: an unknown field (for example `organization_id`, `trip_id` or a client price) is
  refused with `400 VALIDATION_FAILED`, never ignored.
- **Money** is integer euro cents in every field ending in `_cents`, in requests and responses. Currency is always EUR.
- Dates are `YYYY-MM-DD`, times `HH:MM:SS`, time zones IANA names (`Europe/Amsterdam`). Fields documented as
  nullable are always present, with `null` when unknown.
- Fields ending in `_html` are the organiser's rich text as the booking page receives it. **Sanitise before
  rendering** (the platform uses DOMPurify).

### Errors

Every error is JSON `{ "code": "…", "error": "<sentence>", …extra }`.

| Status | `code` | When | Extra fields |
|---|---|---|---|
| 401 | `SITE_KEY_INVALID` | Key missing, malformed, unknown or revoked | — |
| 403 | `SITE_API_DISABLED` | Site not `active`, site mode is not `api`, or organisation not active | — |
| 404 | `NOT_FOUND` | Unknown slug or id, or one of another organisation; closed trip on `GET /trips/{slug}`; result without a valid proof | — |
| 400 | `VALIDATION_FAILED` | Body or query does not fit the schema | `details: [{ "path": "room_selection.0.quantity", "message": "…" }]` (empty `path` = the whole body). A refusal from the booking service itself (for example a person count that does not fit the rooms) has no `details`. |
| 409 | `PACKAGE_ALREADY_REPORTED` | `/hajj/package/report` (§20): another package or number was reported before | — |
| 409 | `PACKAGE_NOT_REPORTED` | `/hajj/package/save` (§20): step 1 is not answered with yes | — |
| 409 | `REGISTRATION_CONVERTED` | `/hajj/package/*` (§20): the registration is placed on a trip and can no longer be changed | — |
| 409 | `PERSON_COUNT_MISMATCH` | `/hajj/package/save` (§20): not the number of persons that was reported in step 1 | — |
| 409 | `DUPLICATE` | `/hajj/package/save` (§20): a passport number or Nusuk e-mail is already used for this season | `details` |
| 410 | `LINK_USED`, `LINK_EXPIRED` | `/complete-profile/*` and `/passport-update/*` (§22): the details were already sent, or the link is too old | — |
| 410 | `LINK_REPLACED` | `/passport-update/*` (§22): a newer link replaced this one | — |
| 413 | `ATTACHMENT_TOO_LARGE` | `POST /messages`: the attachment is over 3 MB decoded | — |
| 422 | `PASSPORT_STILL_INSUFFICIENT` | `/passport-update/submit` (§22): the new passport expires too soon as well | `trips`, `new_link_sent` |
| 422 | `MESSAGES_NOT_CONFIGURED` | `POST /messages`: the organisation has neither a contact email nor an email address | — |
| 429 | `RATE_LIMITED` | Too many calls | `retry_after_seconds` (+ `Retry-After` header) |
| 409 | `TRIP_NOT_BOOKABLE`, `TRIP_SOLD_OUT`, `ROOM_NOT_BOOKABLE`, `ROOM_FULL`, `PAYMENT_METHOD_UNAVAILABLE`, `PAYMENT_PROVIDER_NOT_CONNECTED`, `DISCOUNT_INVALID`, `DISCOUNT_EXPIRED`, `DISCOUNT_EXHAUSTED`, `PRICE_CHANGED`, `BOOKING_NOT_PENDING`, `BOOKING_CANCELLED`, `PAYMENT_ALREADY_COMPLETED`, `CONFLICT` | Booking and checkout refusals, unchanged from the public booking routes | `PRICE_CHANGED`: `new_total_cents`. Discount refusals on create: `new_total_cents`, `discount_code` |
| 400 | `INVALID_CURRENCY`, `PILGRIMS_REQUIRED` | Booking create refusals | — |
| 503 | `PROVIDER_UNAVAILABLE` | Stripe or Mollie did not answer | — |
| 500 | `INTERNAL` | Anything unexpected (logged; `POST /bookings` and checkout also raise a P1 alert) | — |

`SITE_KEY_INVALID`, `SITE_API_DISABLED`, `NOT_FOUND`, `LINK_USED`, `LINK_EXPIRED`,
`LINK_REPLACED` and `PASSPORT_STILL_INSUFFICIENT` answer an English sentence; all other codes answer in the
request language. Code on `code`, never on the sentence.

Failed key checks are limited per caller IP (first `X-Forwarded-For` entry): after 30 failed checks in 15 minutes
a further call with a missing or wrong key answers `429 RATE_LIMITED` instead of `401`, until the window ends. Calls
with a valid key are not affected.

### Rate limits (per site and visitor IP, 15-minute window)

| Endpoint | Limit |
|---|---|
| `POST /trips/{tripSlug}/quote` | 120 |
| `POST /bookings` | 20 |
| `POST /bookings/{bookingId}/checkout` | 10 |
| `GET /bookings/{bookingId}/result` | 120 |
| `POST /events` | 600 |
| `POST /messages` | 5 |
| `POST /complete-profile/open` | 60 |
| `POST /complete-profile/draft` | 120 |
| `POST /complete-profile/upload` | 60 |
| `POST /complete-profile/submit` | 20 |
| `POST /passport-update/open` | 60 |
| `POST /passport-update/submit` | 20 |
| `POST /hajj/package/open` | 60 |
| `POST /hajj/package/report` | 20 |
| `POST /hajj/package/save` | 20 |
| `POST /hajj/package/upload` | 60 |
| `POST /hajj/package/no-package` | 20 |
| `POST /account/forgot-password` | 5 |
| `POST /account/reset-password/validate` | 60 |
| `POST /account/reset-password` | 30 |
| `POST /account/activation/validate` | 60 |
| `POST /account/activation` | 30 |
| `POST /account/activation/resend` | 30 |
| `POST /account/email-change/validate` | 60 |
| `POST /account/email-change/confirm` | 30 |
| `POST /account/email-change/undo` | 30 |
| other `GET` endpoints | no per-visitor limit |

The `/account/*` endpoints also have limits for the site as a whole, whatever visitor addresses it sends: see §21.

## 2. `GET /config`

The site, the organisation's public profile, branding, analytics ids and payment readiness.

Response `200`:

```json
{
  "site": { "id": "3f0c…", "name": "DemoTravel", "integration_mode": "api" },
  "organization": {
    "name": "Demo Travel",
    "slug": "demo-travel",
    "default_locale": "nl",
    "email": "info@demotravel.nl",
    "phone": "+31 20 000 0000",
    "hajj_enabled": true
  },
  "branding": {
    "logo_url": "https://…/logo.png",
    "header_image_url": null,
    "favicon_url": null,
    "background_color": "#f3f4f6",
    "header_background_color": "#000000",
    "secondary_color": "#1a1a1a",
    "text_color": "#000000",
    "button_color": "#112233"
  },
  "analytics": { "ga4_measurement_id": "G-ABC1234", "gtm_container_id": null, "meta_pixel_id": "1234567890" },
  "payment": { "processor": "stripe", "online_ready": true },
  "complete_profile": { "url": null }
}
```

- `organization.slug`, `default_locale`, `email`, `phone`, every `branding.*_url` and `branding.button_color`:
  nullable. The colours fall back to the booking page defaults shown above.
- `analytics`: at most one of `ga4_measurement_id` / `gtm_container_id` is set (same choice as the booking page). A
  malformed id is `null`; the values are safe to put in a script tag.
- `payment.processor`: `"stripe" | "mollie" | null`. `online_ready`: online payment can be taken right now.
- `complete_profile.url`: the site's own page for the details of the travellers; `null` = our mails link to the
  platform's page (§19).

## 3. `GET /trips`

All open trips of the organisation (booking URL on, bookable, not departed), ordered by start date. Trips without a
slug are left out. A sold-out trip is listed (`is_sold_out: true`).

Optional query parameters widen the list, so a site can filter on its own. Both default to `false`; a call without
them answers exactly the list above. A value other than `true` or `false` answers `400 VALIDATION_FAILED`; unknown
parameters are ignored.

| Parameter | When `true` |
|---|---|
| `include_past` | Also the trips that have departed (start date today or earlier, in the organisation's time zone). |
| `include_closed` | Also the trips whose booking URL or bookable switch is off. |

Every trip carries `booking_open` (both switches on and not departed: what the default list holds) and
`has_departed`, so `?include_past=true&include_closed=true` followed by a filter on these two gives any subset. A trip
that is not `booking_open` cannot be opened with `GET /trips/{tripSlug}` (`404`) or booked: use the list entry only.

Response `200`:

```json
{
  "trips": [
    {
      "id": "7a1e…",
      "slug": "umrah-maart-2027",
      "name": "Umrah maart 2027",
      "start_date": "2027-03-01",
      "end_date": "2027-03-15",
      "duration_days": 15,
      "description": "Twee weken Umrah",
      "cover_image_urls": ["https://example.com/cover-1.jpg", "https://example.com/cover-2.jpg"],
      "cover_image_url": "https://example.com/cover-1.jpg",
      "gallery_image_urls": ["https://example.com/gallery-1.jpg", "https://example.com/gallery-2.jpg"],
      "video_url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "from_price_cents": 129900,
      "is_sold_out": false,
      "booking_open": true,
      "has_departed": false,
      "promotion_label": "Vroegboekkorting",
      "texts": [
        { "label": "Periode", "value": "December (11 Dagen)" },
        { "label": "Hotel Mekka", "value": "Address Jabal Omar Makkah | op 200 meter" }
      ],
      "flights": {
        "outbound": {
          "departure_date": "2027-03-01",
          "departure_city": "Amsterdam",
          "departure_iata": "AMS",
          "arrival_city": "Jeddah",
          "arrival_iata": "JED",
          "connection_type": "met_overstap",
          "stopover_cities": ["Istanbul"],
          "airline": "Turkish Airlines",
          "airline_iata": "TK",
          "airline_image_url": "https://example.com/logos/tk.png"
        },
        "return": null
      }
    }
  ]
}
```

- `start_date`, `end_date`, `duration_days` (both days counted), `description`: nullable.
- Photo links: for a company whose app is active and has an API hostname, every link to our storage has that hostname
  (for example `https://api.example.com/storage/v1/object/public/…`). A site that lists the hosts of its images allows
  that hostname as well as the storage host.
- `cover_image_urls`: the cover photos, the photos at the top of the trip page, in the order the organiser set (at most
  16); `[]` when there are none. They are the cover photos of the trip's information dialog (the trip's own settings,
  else the organisation's), else the organisation's header image. A trip that only has the old single cover photo
  answers it as a list of one. `cover_image_url` is always the first one, the trip's card photo, or `null`: a site that
  shows one photo uses it.
- `gallery_image_urls`: the gallery photos (the trip's own, else the organisation's), in order (at most 24); `[]` when
  there are none. They are meant for the "photos" tab of the trip page and for the photo slider of a trip card. This
  list needs no extra request.
  Treat the cover and gallery fields as optional: older platform builds lack them.
- `video_url`: the YouTube link of the trip's cover photos block (the trip's own dialog settings, else the
  organisation's, like the photos), always in the normalised form `https://www.youtube.com/watch?v=<id>`, or `null`
  when there is none. Show it as the last entry of the photo gallery, with the fourth cover photo as its thumbnail.
  A value that does not parse is answered as `null`. Treat the field as optional: older platform builds lack it.
- `from_price_cents`: lowest per-person price of a bookable room of the trip, or `null` when there is none.
- `promotion_label`: the trip's promotion label (the same value as `promotion.label` of `GET /trips/{tripSlug}`), or
  `null` when it is blank or not set.
- `texts`: the labelled texts of the trip, `[{ "label": string, "value": string }]` (see "Labelled texts" below),
  `[]` when there are none. The same list is `trip.texts` of `GET /trips/{tripSlug}`; it needs no extra request.
- `flights.outbound` and `flights.return`: a summary of that direction, or `null` when the trip has none. Departure
  (`departure_date`, `departure_city`, `departure_iata`), `airline`, `airline_iata` and `airline_image_url` come from
  the first leg (lowest `leg_order`); `arrival_city` and `arrival_iata` from the last leg. `stopover_cities` is the arrival city of
  every leg but the last, in leg order (`[]` when there is none). `connection_type` is `"met_overstap"` when the
  direction has more than one leg or a leg says so, `"direct"` for one direct leg, and `null` when unknown. Every
  other field of the summary is nullable. Treat the new fields as optional: older platform builds lack them.
  `airline_image_url` is the airline's logo (a public URL of an image of any aspect ratio), `null` when there is
  none, then show the name alone. It is also optional for the same reason.
- A sold-out trip is listed with `is_sold_out: true`; booking it answers `409 TRIP_SOLD_OUT`.
- `booking_open`, `has_departed`: see the query parameters above. Treat them as optional: older platform builds lack them.

### Labelled texts

The organiser gives a trip free texts as label and value pairs (for example `Periode` = `December (11 Dagen)`), in the
trip's settings and as defaults in the organisation's settings. `texts` is the result, so a site can select by label
which text it shows where:

- The organisation's defaults come first, in their order. A trip text with the same label replaces the value in
  place; trip texts with a new label follow, in the trip's order.
- Labels are matched trimmed, with repeated spaces collapsed and case-insensitive (`hotel  mekka` = `Hotel Mekka`).
  The label in the answer is the spelling of the first one.
- A text with a blank value is left out (that is how a trip hides an organisation default). A label that is not in
  the list means "not set": leave that place empty, or show what the site showed before.
- Values are plain text, at most 300 characters; labels at most 60. At most 40 texts.
- `promotion.label` and `promotion.text_fields` are unchanged: the first five texts in the old fixed fields.

## 4. `GET /trips/{tripSlug}`

Everything the booking page shows for one open trip. The slug must match exactly within the organisation; a closed,
departed or unknown trip answers `404 NOT_FOUND`.

Response `200`:

```json
{
  "trip": {
    "id": "7a1e…",
    "slug": "umrah-maart-2027",
    "name": "Umrah maart 2027",
    "start_date": "2027-03-01",
    "end_date": "2027-03-15",
    "duration_days": 15,
    "description": "Twee weken Umrah",
    "cover_image_urls": ["https://example.com/cover-1.jpg", "https://example.com/cover-2.jpg"],
    "cover_image_url": "https://example.com/cover-1.jpg",
    "video_url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "is_sold_out": false
  },
  "person_types": [
    {
      "name": "Volwassenen",
      "label_singular": "Volwassene",
      "description": null,
      "active": true,
      "category": "adult",
      "min_age": 12,
      "max_age": null,
      "room_places": 1,
      "price_rule": { "kind": "none", "amount_cents": null }
    }
  ],
  "room_types": [
    {
      "room_type_count_id": "5555…",
      "name": "Double",
      "price_per_person_cents": 149900,
      "places": 2,
      "description_1": "Ruime kamer",
      "description_2": null,
      "description_3": null,
      "image_url": null
    }
  ],
  "extras": [
    {
      "code": "visa",
      "name": "Visum",
      "description": null,
      "image_url": "https://example.com/visa.jpg",
      "description_1": "Inclusief afhandeling",
      "description_2": null,
      "description_3": null,
      "category": "passport",
      "price_type": "per_person",
      "unit_price_cents": 15050,
      "max_quantity": null,
      "is_default_selected": false
    }
  ],
  "deposit": { "enabled": true, "percentage": 25 },
  "payment_methods": ["ideal", "cash"],
  "promotion": { "label": null, "text_fields": ["Inclusief visum"] },
  "faq": [{ "question": "Is een visum nodig?", "answer_html": "<p>Ja.</p>", "category": "Praktisch" }],
  "gallery_image_urls": ["https://example.com/gallery-1.jpg", "https://example.com/gallery-2.jpg"],
  "long_info_html": "<p>Umrah maart 2027 …</p>",
  "accommodations": [
    {
      "city": "Makkah",
      "hotel_name": "Hotel",
      "check_in_date": "2027-03-01",
      "first_night_date": null,
      "check_out_date": "2027-03-08",
      "nights": 7,
      "check_in_time": null,
      "check_out_time": null,
      "time_zone": "Asia/Riyadh"
    }
  ],
  "itinerary": {
    "flights": [
      {
        "direction": "outbound",
        "leg_order": 1,
        "connection_type": "direct",
        "airline": "Saudia",
        "airline_iata": "SV",
        "airline_image_url": null,
        "flight_number": "SV 1",
        "departure_date": "2027-03-01",
        "departure_time": "10:00:00",
        "departure_time_zone": "Europe/Amsterdam",
        "departure_airport": "AMS",
        "departure_city": "Amsterdam",
        "departure_iata": "AMS",
        "arrival_time": "18:00:00",
        "arrival_time_zone": "Asia/Riyadh",
        "arrival_airport": "JED",
        "arrival_city": "Jeddah",
        "arrival_iata": "JED"
      }
    ],
    "transport": [
      { "route_name": "Jeddah - Makkah", "transport_type": "bus", "date": "2027-03-01", "time": null, "time_zone": null }
    ],
    "activities": [
      { "name": "Umrah", "description": null, "activity_type": null, "date": "2027-03-02", "time": null, "time_zone": null }
    ]
  }
}
```

- `person_types`: the trip's person types in booking-page order. Use `name` as the key in `travelers`.
  `price_rule.kind`: `none` (pays the per-person price of the room), `fixed` (pays `amount_cents`, takes no room
  place), `discount` (room price minus `amount_cents`). `amount_cents` is `null` for `none`. Skip types with
  `active: false`.
- `room_types`: the bookable rooms with a price. Send `room_type_count_id` in `room_selection`.
  `price_per_person_cents` is the price of **one place** (one person) in that room type. `places` (2 for a
  "2-persoons" room) is information for the visitor only: never multiply by it. See "Rooms are booked in places"
  in §5.
- `person_types[].room_places`: the room places one traveller of that type takes (usually 1; a baby with `0` takes
  none).
- `extras`: active extras only. Send `code` as `extra_code` in `extras_selection`. `price_type`: `per_person` or
  `per_booking`. `image_url` is the organiser's photo of the extra and `description_1` to `description_3` are its
  three text lines (the "Text field 1-3" columns of the extras table); `category` is the category the organiser chose for the extra (a fixed key such as `dinner`, `baggage` or
  `passport`). All
  five are `null` when blank. `description` is unchanged.
- `deposit.percentage`: nullable. `payment_methods`: the `payment_provider` values a booking may send, from
  `ideal`, `bancontact`, `creditcard`, `online` (the processor's own page with every method) and `cash`.
- `faq`, `long_info_html`, `promotion.text_fields`: HTML, see §1. `long_info_html` has the trip placeholders filled
  in; nullable.
- `trip.cover_image_urls`, `trip.cover_image_url`: the cover photos at the top of the trip page, as in §3; `cover_image_url` is nullable.
- `trip.texts`: the labelled texts of the trip, as in §3 ("Labelled texts").
- `trip.video_url`: the trip's YouTube link (normalised watch url), nullable, as in §3.
- `gallery_image_urls`: the photos the organiser added to the trip's gallery, in order (at most 24); `[]` when there
  are none. Use them in the "photos" tab of the trip page (the same list is on every trip of `GET /trips`).
- `faq[].category`: the group the organiser gave the question (free text, for example `Begeleiding`, `Betalen`,
  `Praktisch`), `null` when it has none. Build a group menu from the distinct values, in order of first use.
- `accommodations[]`: one hotel stay each. `check_in_date` is the real arrival date. `first_night_date`
  (`YYYY-MM-DD`) is the first night the room is needed, for example the day before `check_in_date` after an early
  landing; it is `null` when the organizer set none, and the stay then starts on `check_in_date`. `nights` is the
  number of hotel nights, counted from `first_night_date`, else from `check_in_date`, up to `check_out_date`; it is
  `null` when the start date or `check_out_date` is missing. Show `nights` instead of subtracting the dates
  yourself. Treat `first_night_date` and `nights` as optional: older platform builds lack them.
- `itinerary.flights[].direction`: `outbound` or `return`; flights of another kind are left out. Only activities the
  organiser shows in the schedule are listed. `airline_iata` is the IATA code of the flight's airline (for picking
  a logo), `null` when the flight has no airline selected. `airline_image_url` is the airline's logo (a public URL
  of an image of any aspect ratio) to show for `airline`; `null` when there is none, then show the name alone. Treat
  it as optional: older platform builds lack it. Every other field of flights, transport, activities and
  accommodations is nullable.

## 5. `POST /trips/{tripSlug}/quote`

The server price of a selection, through exactly the steps `POST /bookings` runs. Send its `total_cents` back as
`expected_total_cents`.

Request:

```json
{
  "travelers": { "Volwassenen": 2 },
  "room_selection": [{ "room_type_count_id": "5555…", "quantity": 2 }],
  "extras_selection": [{ "extra_code": "visa", "quantity": 2 }],
  "payment_method": "deposit",
  "payment_provider": "ideal",
  "discount_code": "ZOMER"
}
```

| Field | Type | Rules |
|---|---|---|
| `travelers` | object | person type `name` → count (integer 0–99), at most 20 keys |
| `room_selection` | array, 1–50 | `room_type_count_id` (uuid, a room of this trip), `quantity` (integer 1–99) = the number of **places (persons)** booked in that room type, not a number of rooms; `occupancy` (integer 1–99) is accepted but should be left out. See "Rooms are booked in places" below. |
| `extras_selection` | array, optional, ≤ 50 | `extra_code` (string), `quantity` (integer 0–99) |
| `payment_method` | `"full"` \| `"deposit"` | |
| `payment_provider` | optional, one of `payment_methods` | When sent, the method must be offered (`409 PAYMENT_METHOD_UNAVAILABLE`); when left out it is not checked. It never changes the price. |
| `discount_code` | optional string, ≤ 64 | Decided exactly as the booking page's "Toepassen" |

Response `200`:

```json
{
  "currency": "EUR",
  "rooms_cents": 299800,
  "persons_cents": 0,
  "persons_discount_cents": 0,
  "extras_cents": 30100,
  "subtotal_cents": 329900,
  "promo_discount_cents": 10000,
  "total_cents": 319900,
  "deposit_cents": 79975,
  "discount": { "code_id": "4444…", "amount_cents": 10000 }
}
```

- `subtotal_cents` = total before the code; `total_cents` = `subtotal_cents - promo_discount_cents`.
- The example: two adults share the "Double" room type of §4 (`places: 2`, € 1.499 p.p.): `quantity: 2`,
  `rooms_cents` 2 × 149900 = 299800, a visa per person (2 × 15050 = 30100) and a code worth € 100.
- `deposit_cents`: indicative deposit of `total_cents`, only when `payment_method` is `deposit` and the trip takes
  deposits; else `null`. The checkout decides the final amount.
- `discount`: `null` without a code; `{ "code_id", "amount_cents" }` when accepted (send `code_id` as
  `discount_code_id` to `POST /bookings`); `{ "refusal": "DISCOUNT_INVALID" | "DISCOUNT_EXPIRED" |
  "DISCOUNT_EXHAUSTED", "message": "<sentence>" }` when refused (the totals are then without the code).
- Errors: `404 NOT_FOUND` (slug or room not of this trip), `400 VALIDATION_FAILED` (also when the places do not
  match the travellers, see "Rooms are booked in places" below), `409 TRIP_NOT_BOOKABLE | TRIP_SOLD_OUT | ROOM_NOT_BOOKABLE |
  PAYMENT_METHOD_UNAVAILABLE`, `429`.

### Rooms are booked in places

In `room_selection`, `quantity` is the number of **places (persons)** booked in that room type, exactly as the
platform's own booking page counts "plekken" per room type. It is never a number of rooms.

- Needed places = Σ over person types of `travelers[name] × room_places` (from `person_types`). A baby with
  `room_places: 0` needs no place.
- Σ `quantity` over all chosen room types must equal the needed places. Otherwise the quote and the booking answer
  `400 VALIDATION_FAILED` without `details` ("Het aantal gekozen kamerplekken (1) komt niet overeen met … (2)").
  Check it on the site before asking a quote.
- The price of a room line is `quantity × price_per_person_cents`.
- One traveller may take one place in a 2-person room type (`quantity: 1` is valid there). Two adults sharing one
  2-person room are `quantity: 2` of that room type, not `1`.
- A room type's `places` is information for the visitor only: never multiply by it.
- Leave `occupancy` out.

Examples for a trip with one room type "2-persoons" (`places: 2`, € 1.000 p.p., adults `room_places: 1`):

| `travelers` | `room_selection` | Answer |
|---|---|---|
| `{ "Volwassenen": 2 }` | `[{ "room_type_count_id": "…", "quantity": 1 }]` | `400 VALIDATION_FAILED` (1 place for 2 persons) |
| `{ "Volwassenen": 2 }` | `[{ "room_type_count_id": "…", "quantity": 2 }]` | `200`, `rooms_cents` 200000 |
| `{ "Volwassenen": 1 }` | `[{ "room_type_count_id": "…", "quantity": 1 }]` | `200`, `rooms_cents` 100000 |

## 6. `POST /bookings`

Creates the booking through the public booking service. Headers: `Idempotency-Key` (uuid, recommended).

Request:

```json
{
  "trip_slug": "umrah-maart-2027",
  "main_booker": {
    "first_name": "Fatima",
    "last_name": "Al-Zahra",
    "email": "fatima@example.com",
    "phone": "+31612345678",
    "gender": "female",
    "date_of_birth": "1990-01-01",
    "address": "Teststraat 1",
    "postal_code": "1234 AB",
    "city": "Amsterdam",
    "country": "Nederland"
  },
  "travelers": { "Volwassenen": 2 },
  "room_selection": [{ "room_type_count_id": "5555…", "quantity": 2 }],
  "extras_selection": [{ "extra_code": "visa", "quantity": 2 }],
  "payment_method": "deposit",
  "payment_provider": "ideal",
  "discount_code_id": "4444…",
  "expected_total_cents": 319900,
  "currency": "EUR"
}
```

| Field | Type | Rules |
|---|---|---|
| `trip_slug` | string | exact slug of a trip of the organisation |
| `main_booker` | object | `first_name`, `last_name` (1–200), `email` (valid e-mail) required; `phone`, `address`, `postal_code`, `city`, `country` optional strings ≤ 200; `gender` optional `"male"` \| `"female"`; `date_of_birth` optional `YYYY-MM-DD` |
| `travelers`, `room_selection`, `extras_selection`, `payment_method` | | as in the quote; `quantity` in `room_selection` counts places (persons), see §5 "Rooms are booked in places" |
| `payment_provider` | required | one of the trip's `payment_methods` |
| `discount_code_id` | uuid or `null`, optional | the `discount.code_id` of the quote |
| `expected_total_cents` | integer ≥ 0, **required** | the quote's `total_cents` as shown to the visitor |
| `currency` | optional `"EUR"` \| `"eur"` | |

Response `201`:

```json
{
  "booking": {
    "id": "9a6d…",
    "booking_number": "2027-0042",
    "payment_status": "pending",
    "booking_status": "pending"
  },
  "result_proof": "9a6d….3be1f0…"
}
```

- `result_proof`: keep it server-side (for example in the site's own session or an httpOnly cookie) and send it as
  `proof` to `GET /bookings/{id}/result` and as `result_proof` to `POST /bookings/{id}/checkout`. It is the only
  proof for a cash booking, and the only key to the booking's payment page.
- `409 PRICE_CHANGED` with `new_total_cents` when the server total differs from `expected_total_cents`: show the new
  amount, let the visitor confirm, and resend with `expected_total_cents = new_total_cents`.
- Other errors: `404 NOT_FOUND` (slug or room not of this trip), `400 VALIDATION_FAILED | INVALID_CURRENCY |
  PILGRIMS_REQUIRED`, `409 TRIP_NOT_BOOKABLE | TRIP_SOLD_OUT | ROOM_NOT_BOOKABLE | ROOM_FULL |
  PAYMENT_METHOD_UNAVAILABLE | DISCOUNT_INVALID | DISCOUNT_EXPIRED | DISCOUNT_EXHAUSTED | CONFLICT`, `429`, `500`.
- A cash booking (`payment_provider: "cash"`) needs no checkout: go straight to the result page.

## 7. `POST /bookings/{bookingId}/checkout`

Opens the payment page (Stripe Checkout or Mollie) of a booking of the organisation.

Request:

```json
{
  "payment_method": "deposit",
  "return_base_url": "https://www.demotravel.nl/nl",
  "result_proof": "9a6d….3be1f0…"
}
```

| Field | Rules |
|---|---|
| `payment_method` | `"full"` \| `"deposit"` |
| `result_proof` | **required** string (1–512 characters): the `result_proof` that `POST /bookings` returned for this booking. Checked first, before the booking is read: missing, malformed, wrong, or the proof of another booking → `404 NOT_FOUND` (the same answer as an unknown booking) |
| `return_base_url` | `https://` (plain `http://` only for `localhost` and `127.0.0.1`); its origin (scheme, host, port) must equal the origin of one of the site's `base_urls`; an optional path prefix of plain segments (`A-Z a-z 0-9 . _ ~ -`); no user or password, no `?`, no `#`, no `%`, `\` or whitespace; at most 2048 characters. A trailing slash is removed. Anything else: `400 VALIDATION_FAILED` with `details[0].path = "return_base_url"`. |

Response `200`:

```json
{ "url": "https://checkout.stripe.com/c/pay/cs_test_…", "session_id": "cs_test_…" }
```

Send the visitor to `url`. The provider returns the visitor to the site, with the same paths and parameters as the
platform's own pages:

| Processor | Outcome | Return URL |
|---|---|---|
| Stripe | paid | `{return_base_url}/booking/success?booking_id=<id>&session_id=<session id>` |
| Stripe | cancelled | `{return_base_url}/booking/cancel?booking_id=<id>[&token=<completion token>]` |
| Mollie | any | `{return_base_url}/booking/return?booking_id=<id>&payment_id=<payment id>` |

Errors: `404 NOT_FOUND` (no valid `result_proof` for this booking, booking of another organisation, or not a
uuid), `400 VALIDATION_FAILED` (another field wrong, with a valid proof),
`409 BOOKING_NOT_PENDING | BOOKING_CANCELLED | PAYMENT_ALREADY_COMPLETED | PAYMENT_PROVIDER_NOT_CONNECTED |
TRIP_NOT_BOOKABLE`, `503 PROVIDER_UNAVAILABLE`, `429`, `500`.

## 8. `GET /bookings/{bookingId}/result`

The outcome of a booking, for the site's `/booking/success`, `/booking/cancel` and `/booking/return` pages. The state
comes only from the stored booking (the payment webhook decides); a return URL proves nothing by itself.

Query: **exactly one** of

| Parameter | Source |
|---|---|
| `proof` | `result_proof` of `POST /bookings` |
| `session_id` | Stripe return URL |
| `token` | Stripe cancel URL (completion token) |
| `payment_id` | Mollie return URL |

Response `200`:

```json
{
  "state": "paid",
  "purchase_event_due": true,
  "booking": {
    "id": "9a6d…",
    "booking_number": "2027-0042",
    "booking_status": "confirmed",
    "payment_status": "deposit_paid",
    "payment_method": "deposit",
    "payment_provider": "ideal",
    "travelers_count": 2,
    "total_cents": 319900,
    "deposit_cents": 79975,
    "paid_cents": 79975,
    "open_cents": 239925
  },
  "trip": { "name": "Umrah maart 2027", "slug": "umrah-maart-2027", "start_date": "2027-03-01", "end_date": "2027-03-15" }
}
```

- `state`: `paid` (paid or deposit paid), `cash_received` (cash booking, to pay at the office), `processing`
  (payment not confirmed yet: poll again after a few seconds), `cancelled`.
- `purchase_event_due`: `true` exactly once per booking (when the state is `paid` or `cash_received`). Fire the
  purchase analytics event (GA4 / Meta) only then.
- Side effect: for a cash booking, the first call that gets `purchase_event_due: true` also sends the booking
  confirmation e-mail, as the platform success page does. A failed mail never changes the answer.
- `booking_status`, `payment_status`, `payment_method`, `payment_provider`, `deposit_cents`, `trip.slug` and the trip
  dates: nullable. `paid_cents` / `open_cents` are `0` / `total_cents` while the balance cannot be read.
- Errors: `404 NOT_FOUND` (no valid proof, booking of another organisation, not a uuid), `400 VALIDATION_FAILED`
  (no proof, two proofs, an unknown parameter), `429 RATE_LIMITED` with `retry_after_seconds` (more than 120 calls
  in 15 minutes per site and visitor IP, see §1; counted before the proof is checked). Poll a `processing` state
  every few seconds, not faster.

## 9. `POST /events`

Booking funnel events of a trip of the organisation, for the organiser's trip dashboard.

Request:

```json
{
  "trip_slug": "umrah-maart-2027",
  "session_id": "c0ffee00-…",
  "device_type": "mobile",
  "events": [
    { "type": "view_page" },
    { "type": "interaction_rooms", "metadata": { "rooms": 2 } }
  ]
}
```

| Field | Rules |
|---|---|
| `trip_slug` | a trip of the organisation (open or not) |
| `session_id` | uuid, one per visitor session |
| `device_type` | `mobile` \| `desktop` \| `tablet` |
| `events` | 1–20 items: `type` (below), optional `metadata`: flat object, ≤ 20 keys (key ≤ 64 characters), values string (≤ 500), number, boolean or `null` |

`type`: `view_page`, `interaction_start`, `interaction_persons`, `interaction_rooms`, `interaction_extras`,
`interaction_payment_schedule`, `step_1_completed`, `interaction_details_form`, `interaction_payment_method`,
`step2_details`, `click_book`, `purchase_attempt`, `purchase_completed`.

Response: `204` without a body. Errors: `404 NOT_FOUND` (trip), `400 VALIDATION_FAILED`, `429`, `500`.

## 10. Flow for a client site

1. `GET /config` and `GET /trips` for the site's pages; `GET /trips/{slug}` for a trip page.
2. On every change of the booking form: `POST /trips/{slug}/quote`.
3. Submit: `POST /bookings` with `expected_total_cents = quote.total_cents` and a fresh `Idempotency-Key`. Store
   `result_proof` server-side.
4. Online payment: `POST /bookings/{id}/checkout` with `return_base_url = RIHLAAH_SITE_URL` and the stored
   `result_proof`, redirect to `url`.
   Cash: go to the site's success page.
5. Result pages: `GET /bookings/{id}/result` with the proof from the URL or the stored `result_proof`. Fire the
   purchase event only when `purchase_event_due` is `true`.
6. Throughout: `POST /events` in small batches.

## 11. Hajj endpoints: general rules

Slice 2 of card #756. The Hajj endpoints are the public Hajj page's API (`/api/public/hajj/<org>/<season>/…`) for a
client site: same bodies, same checks, same storage, same error codes. The organisation is always the key's;
the season is matched by its **exact** slug within that organisation (old slugs are not redirected).

- **Module off:** when the organisation's Hajj module is off (`GET /config` → `organization.hajj_enabled: false`),
  every Hajj endpoint answers `404 NOT_FOUND`, also `GET /hajj/seasons`.
- **Published only:** a season in `draft` or `archived` reads as unknown: `404 NOT_FOUND`. There is no preview.
- **Language:** the `error` sentences and the season's default texts follow `Accept-Language`, else the
  organisation's `default_locale`, else Dutch. An organisation with its own Hajj template always gets Dutch texts.
- **Errors** of the Hajj endpoints of §12–§17 have the Hajj shape `{ "code", "error", "fields"? }` (the personal
  package page of §20 has the shape of §1, like `/complete-profile/*`):

| Status | `code` | When | Extra |
|---|---|---|---|
| 404 | `NOT_FOUND` | module off, unknown or unpublished season, season or draft of another season or organisation | — |
| 422 | `CLOSED` | the registration window is not open (drafts, upload, registrations) | — |
| 422 | `INVALID` | upload or registration not valid | registration: `fields: { "<field>": "<sentence>" }` |
| 422 | `DRAFT_EXPIRED` | draft token wrong, draft older than 24 hours or already used | — |
| 409 | `DUPLICATE` | this passport number or Nusuk e-mail is already registered for the season | for a passport number `fields.passport_number`, the sentence for the field |
| 400 | `INVALID` | `POST …/events`: the batch is not valid | — |
| 400 | `VALIDATION_FAILED` | site-only input: `base_url` refused or an unknown query parameter (shape of §1, with `details`) | `details` |
| 429 | `RATE_LIMITED` | too many calls | `retry_after_seconds` + `Retry-After` |
| 500 | `INTERNAL` | anything unexpected | — |

- **`base_url`** (season page on the client site): the absolute URL of the page where the site shows this season,
  for example `https://www.demotravel.nl/hadj/2027`. Same rules as the checkout's `return_base_url` (§7): https (http
  only for `localhost` / `127.0.0.1`), origin in the site's `base_urls`, plain path segments, no query, fragment,
  credentials, `%`, `\` or whitespace, at most 2048 characters; a trailing slash is removed.
- **Rate limits** (per site and visitor IP, 15-minute window, same numbers as the public routes):

| Endpoint | Limit |
|---|---|
| `POST /hajj/seasons/{seasonSlug}/drafts` | 20 |
| `POST /hajj/seasons/{seasonSlug}/drafts/{draftId}/upload` | 60 |
| `POST /hajj/seasons/{seasonSlug}/registrations` | 5 |
| `POST /hajj/seasons/{seasonSlug}/events` | 3000 |
| `POST /hajj/seasons/{seasonSlug}/potentials` | 600 saves, of which 20 may start a new entry |
| `POST /hajj/seasons/{seasonSlug}/progress-link` | 5 |
| `POST /hajj/seasons/{seasonSlug}/price-updates` | 5 |
| `GET` Hajj endpoints | no per-visitor limit |

## 12. `GET /hajj/seasons`

The published Hajj seasons of the organisation, by expected start date.

Response `200`:

```json
{
  "seasons": [
    {
      "slug": "hadj-mei-2027",
      "label": "Hadj mei 2027",
      "hijri_year": 1448,
      "expected_start_date": "2027-05-14",
      "expected_end_date": "2027-05-30",
      "registration_opens_at": null,
      "registration_closes_at": "2027-03-01T00:00:00+00:00",
      "registration_state": "open"
    }
  ]
}
```

- `label`: the display label the season page shows (with the month of the start date in the request language).
- `registration_opens_at` / `registration_closes_at`: ISO timestamps or `null` (`null` = no bound on that side).
- `registration_state`: `not_yet_open` | `open` | `closed`, computed now.
- Errors: `404 NOT_FOUND` (module off).

## 13. `GET /hajj/seasons/{seasonSlug}`

The public view of one published season: everything the platform's Hajj page renders. Query: optional `base_url`
(§11); any other parameter is refused.

Response `200`:

```json
{
  "organization": { "name": "Demo Travel", "email": "info@demotravel.nl", "phone": null, "template": null },
  "season": {
    "slug": "hadj-mei-2027",
    "label": "Hadj mei 2027",
    "hijri_year": 1448,
    "expected_start_date": "2027-05-14",
    "expected_end_date": "2027-05-30",
    "registration_opens_at": null,
    "registration_closes_at": null,
    "registration_state": "open",
    "min_age": null,
    "max_persons": 10,
    "privacy_url": null,
    "whatsapp_number": "+31600000000",
    "community_url": null,
    "saudi_partner_names": ["Partner A"],
    "passport_copy_requirement": "required",
    "photo_requirement": "required",
    "features": {
      "dates": true,
      "other": false,
      "updates": false,
      "device": false,
      "team": true,
      "packages": true,
      "questions": []
    }
  },
  "content": {
    "hero_title": "Hadj 1448 met Demo Travel",
    "hero_intro": "…",
    "hero_body": "…",
    "trust": { "title": "…", "intro": "…", "items": [{ "title": "…", "subtitle": null, "text": "…" }] },
    "price": { "title": "…", "text": "…" },
    "phases": ["Voorbereiden", "Boeken", "Wachten"],
    "guide_title": "…",
    "guide_intro": "…",
    "faq": [{ "question": "…", "answer": "…" }],
    "ritual_guide_url": null,
    "team": {
      "guides": [{ "name": "…", "role": "…", "text": "…", "languages": "…" }],
      "reviews": [{ "quote": "…", "author": "…" }]
    }
  },
  "steps": [
    {
      "key": "register",
      "number": 1,
      "phase": 1,
      "title": "…",
      "place": "organization",
      "duration_label": "5 minuten",
      "nusuk_label": null,
      "intro": "…",
      "how": ["…"],
      "needs": [{ "term": "Paspoort", "text": "…" }],
      "nusuk_requirements": [],
      "notes": [],
      "video_url": null,
      "cta": { "label": "…", "target": "photo_tool", "url": null },
      "next_label": "…"
    }
  ],
  "base_path": "/hadj/2027",
  "season_url": "https://www.demotravel.nl/hadj/2027",
  "packages": {
    "currency": "SAR",
    "room_types": ["4-persoons", "3-persoons", "2-persoons"],
    "items": [
      {
        "id": "4a1f0f8e-0000-4000-8000-000000000201",
        "name": "Pakket 201",
        "category": "Premium",
        "start_date": "2027-05-05",
        "end_date": "2027-05-23",
        "stays": [
          {
            "city": "Medina",
            "hotel_name": "Novotel Madinah",
            "stars": 5,
            "image_url": null,
            "distance_to_mosque_meters": 300,
            "check_in_date": "2027-05-05",
            "check_out_date": "2027-05-09"
          }
        ],
        "flights": [
          {
            "airline": "Emirates",
            "airline_iata": "EK",
            "airline_image_url": null,
            "flight_price": 6208,
            "note": null,
            "outbound": {
              "departure_city": "Amsterdam",
              "departure_iata": "AMS",
              "departure_time": "15:25",
              "arrival_city": "Medina",
              "arrival_iata": "MED",
              "arrival_time": "03:00",
              "arrival_day_offset": 1
            },
            "return": null,
            "prices": { "4-persoons": 37903.18, "3-persoons": 42917.64, "2-persoons": 52936.62 }
          }
        ]
      }
    ]
  }
}
```

- `organization.template`: the organisation's own template key (`null` for the generic page); a site with its own
  design can ignore it. Branding and analytics ids are in `GET /config`.
- `season.passport_copy_requirement` / `photo_requirement`: `required` | `optional` | `hidden` (hidden: do not
  ask for it; an upload of that kind answers `422 INVALID`). `max_persons` includes the main booker, so
  `companion_count` ≤ `max_persons - 1`. Every `season` field shown as `null` above is nullable.
- Texts are plain text, not HTML. They may contain `[[Chip label]]` markers, which the platform page renders as a
  Nusuk button label.
- `season.features`: the optional parts of the season page, `true` when switched on; `questions` lists the
  optional registration questions that are asked.
- `packages`: the Nusuk packages with their hotels, flights and prices. `null` unless
  `season.features.packages` is on and at least one active package has a hotel or a flight; also `null` when the
  overview cannot be read, so a site treats `null` as "show no section". All prices are in Saudi riyal.
  - `room_types`: every room type with a price in any listed package, largest first.
  - `items`: in the organizer's order, then by name. `id` is the only database id in this API; use it for anchors,
    do not store it.
  - `items[].stays`: in visiting order; hotel fields come from the platform's hotel catalogue. Dates are
    `YYYY-MM-DD`.
  - `items[].flights`: one per airline option. `outbound` / `return` are `null` when nothing is known. Times are
    `HH:MM`, the clock time at the airport; `arrival_day_offset` is the number of days after departure (0 to 2).
    `prices` has only the room types with a price. `airline_image_url` is the airline's logo (a public URL of a
    small square image) to show left of `airline`; `null` when there is none, then show the name alone.
  - Every field that can be unknown (`category`, the dates, `stars`, `image_url`, `distance_to_mosque_meters`,
    `airline_iata`, `airline_image_url`, `flight_price`, `note` and the members of a flight way) is nullable.
- `content.team`: shown while `season.features.team` is on; both lists are empty when nothing is filled in.
- `steps[].place`: `organization` | `nusuk` | `wait`. `steps[].cta.target`: `photo_tool` (link to
  `{base_path}#<photo step anchor>` on the site), `status` or `url` (then `url` is set). `cta` and every field
  ending in `_label` or `_url` are nullable.
- `base_path`: path prefix of the season page on the site, without a trailing slash: the path of `base_url` (`""`
  when `base_url` is the site root). Without `base_url`: the neutral `/hadj/{seasonSlug}`.
- `season_url`: `base_url` normalised, or `null` without it.
- Errors: `404 NOT_FOUND` (§11), `400 VALIDATION_FAILED` (`details[0].path = "base_url"` or the unknown parameter).

## 14. `POST /hajj/seasons/{seasonSlug}/drafts`

A registration draft: the place the photos of one form session go. Valid 24 hours, for one registration. The body
is ignored (send `{}`).

Response `201`:

```json
{ "draft_id": "7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f", "draft_token": "<48 lowercase hex characters>" }
```

Keep `draft_token` server-side or in the visitor's form session; it is the only proof for uploads and for the
registration. Errors: `404 NOT_FOUND`, `422 CLOSED`, `429`, `500 INTERNAL`.

## 15. `POST /hajj/seasons/{seasonSlug}/drafts/{draftId}/upload`

One Nusuk-ready photo of the **main booker** into a draft of this season. The draft must have been made for this
season (and so for this organisation); any other draft id answers `404 NOT_FOUND`.

Request: `Content-Type: multipart/form-data` (let the HTTP client set the boundary) with these form fields.
Send the draft token as the field `draft_token`. The header `X-Draft-Token: <draft_token>` is still read when the
field is absent, but a proxy between the visitor and the API can drop it, so send both or the field.

| Field | Value |
|---|---|
| `file` | the image file, at most 1 MiB. `kind=pasfoto`: PNG of exactly 480 × 640 pixels. `kind=passport`: JPEG, long side at most 1200 pixels. The content is checked (magic bytes and header dimensions); the file name and declared type are ignored |
| `kind` | `pasfoto` (passport photo) or `passport` (copy of the passport page) |
| `person_key` | always `"0"` (the main booker) |
| `draft_token` | the `draft_token` of this draft |

Response `200`:

```json
{ "path": "drafts/hajj/7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f/0/pasfoto_1765900000000.png" }
```

Send `path` back as `photo_path` (`pasfoto`) or `passport_path` (`passport`) in the registration. The file is stored
encrypted; it cannot be downloaded through the site API.

Errors: `404 NOT_FOUND` (season or draft), `422 CLOSED`, `422 DRAFT_EXPIRED` (wrong token, expired or used draft),
`422 INVALID` (missing or wrong field, wrong `person_key`, a kind the season hides, or a file that fails the photo
check; then `error` says what is wrong in the request language), `429`, `500 INTERNAL` (storage failed).

When the picture itself is refused (the file check), the `422 INVALID` body also carries
`"reason": "invalid_file"`: the visitor has to choose another file. Every other failure is technical and not the
visitor's fault. Let them try again, and let them send the registration without that photo by naming it in
`photos_failed` (section 16).

## 16. `POST /hajj/seasons/{seasonSlug}/registrations`

The short Hajj pre-registration: the main booker plus the number of co-travellers. Same body as the public page,
plus the optional `base_url`.

Request:

```json
{
  "first_name": "Ahmed",
  "last_name": "Testboeker",
  "gender": "male",
  "email": "ahmed@example.com",
  "phone": "+31612345678",
  "passport_number": "NX0011234",
  "companion_count": 2,
  "passport_path": "drafts/hajj/7d0f3c1e-…/0/passport_1765900000000.jpg",
  "photo_path": "drafts/hajj/7d0f3c1e-…/0/pasfoto_1765900000000.png",
  "consent": true,
  "draft_id": "7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f",
  "draft_token": "<48 lowercase hex characters>",
  "website": "",
  "base_url": "https://www.demotravel.nl/hadj/2027"
}
```

| Field | Rules |
|---|---|
| `first_name`, `last_name` | required, 1–100 characters |
| `gender` | `male` \| `female` |
| `email` | required e-mail, ≤ 254 characters |
| `phone` | required, `^\+?[0-9][0-9\s()-]{5,19}$` |
| `passport_number` | 5–20 letters and digits (spaces are removed, stored upper case) |
| `companion_count` | integer 0–49 and ≤ the season's `max_persons - 1` |
| `passport_path`, `photo_path` | the `path` of an upload into this registration's draft; required or not per the season's requirement, `null` or left out when hidden |
| `consent` | must be `true` |
| `draft_id`, `draft_token` | the draft of the uploads (required when a path is sent). A draft of another season or organisation: `404 NOT_FOUND` |
| `website` | honeypot: render it as a hidden field and send what the visitor's browser sent. Non-empty → a fake `201` with a made-up number; nothing is stored or mailed. Checked before the registration window |
| `potential_token` | optional: the token of the half-filled form (see `/potentials` below). The entry leaves the organiser's list of potentials; a wrong or unknown token never refuses the registration |
| `base_url` | optional (§11): the season page on the site. The confirmation mail's "next step" link goes to `{base_url}#stap-2-documenten-klaarzetten`. Without it the link goes to the platform's own season page |

Unknown fields are ignored (as on the public route).

Response `201`:

```json
{ "registration_number": "HAJJ-2027-00042" }
```

The visitor gets the confirmation mail and the organiser a dashboard alert; a failed mail never changes the answer.

Errors: `400 VALIDATION_FAILED` (`base_url`), `404 NOT_FOUND`, `422 CLOSED`, `422 INVALID` + `fields` (one sentence
per wrong field, in the request language), `422 DRAFT_EXPIRED`, `409 DUPLICATE`, `429`, `500 INTERNAL`.

### `POST /hajj/seasons/{seasonSlug}/potentials`

What a visitor typed in the Hajj form before sending it (card #860), for the organiser's list of potentials. One
browser is one entry: the site's page makes a random token and sends the **whole form** with it after each pause.

```json
{
  "token": "<48 lowercase hex characters>",
  "revision": 1767132000000,
  "fields": { "first_name": "Anass", "companion_count": 2 },
  "photo_path": "drafts/hajj/7d0f3c1e-…/0/pasfoto_1765900000000.png",
  "passport_path": null,
  "draft_id": "7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f",
  "draft_token": "<48 lowercase hex characters>",
  "website": ""
}
```

| Field | Rules |
|---|---|
| `token` | made by the browser, 48 lowercase hex characters (24 random bytes), one per season, kept until the form is sent or cleared |
| `revision` | a whole number that rises with every save of this token: `max(last + 1, Date.now())`. A lower or equal one is ignored |
| `fields` | the field names of the registration (§16), all optional. A text that is too long is cut; a value of a wrong type and an unknown name are dropped; the rest is saved |
| `photo_path`, `passport_path`, `draft_id`, `draft_token` | the uploads (§14, §15). Add the draft on the site server when a path is sent. Without a valid draft the text is saved and the stored photos stay as they are |
| `website` | the honeypot of §16. Non-empty: `204`, nothing is stored |

`{ "token": "…", "erase": true }` deletes the entry; so does a save without a filled-in field or photo. Erasing also
works after the registration closed.

The body is read as JSON whatever its `Content-Type` is, so a site may pass on a `navigator.sendBeacon` body.
Response `204` without a body, also when the save was old or the token already became a registration. Errors:
`404 NOT_FOUND`, `422 CLOSED`, `400 INVALID`, `429` with `Retry-After`, `500 INTERNAL`. On `404` and `422` the page
stops saving; on `429` it waits. An entry is deleted 90 days after its last activity.

## 17. `POST /hajj/seasons/{seasonSlug}/events`

The anonymous analytics events of the site's Hajj page, for the organiser's Hajj dashboard. No personal data.

Request:

```json
{
  "visitorId": "11111111-2222-4333-8444-555555555555",
  "sessionId": "66666666-7777-4888-8999-aaaaaaaaaaaa",
  "deviceType": "mobile",
  "source": "whatsapp",
  "events": [{ "type": "page_view" }, { "type": "step_view", "stepKey": "register" }, { "type": "faq_open", "target": "faq-1" }]
}
```

| Field | Rules |
|---|---|
| `visitorId`, `sessionId` | uuid (camelCase field names, as the public route) |
| `deviceType` | `mobile` \| `desktop` \| `tablet` |
| `source` | `direct` \| `whatsapp` \| `google` \| `social` \| `website` \| `other` |
| `events` | 1–20 items: `type`; optional `stepKey` (`^[a-z0-9]+(-[a-z0-9]+)*$`, ≤ 64) and `target` (`^[a-zA-Z0-9_.-]{1,64}$`) |

`type`: `page_view`, `hero_click`, `faq_open`, `whatsapp_click`, `community_link_click`, `step_view`, `step_complete`,
`where_am_i`, `already_registered`, `step_link_click`, `form_start`, `photo_tool_open`, `photo_added`,
`submit_attempt`, `submit_error`, `registration_sent`.

The body is strict: any other field (an organisation or season id) refuses the whole batch with `400 INVALID`.
Response `204` without a body. Errors: `404 NOT_FOUND`, `400 INVALID`, `429`, `500 INTERNAL`.

### `POST /hajj/seasons/{seasonSlug}/progress-link`

Only while `season.features.device` is on (else `404`). Mails the visitor a link to go on with the guide on another
device: `{base_url}#verder=<progress>`, in the organisation's branding.

```json
{ "email": "visitor@example.com", "progress": "4.1-2-3", "base_url": "https://www.demotravel.nl/hadj/2027" }
```

`progress`: the number of the open step, a dot, then the numbers of the finished steps joined by `-` (`1.` = none).
`base_url` as in §11. Response `200` `{ "ok": true }`. Errors: `400 VALIDATION_FAILED` (`base_url`), `404`,
`422 INVALID` (`fields.email`), `429`, `500 INTERNAL` (the mail was not sent).

### `POST /hajj/seasons/{seasonSlug}/price-updates`

Only while `season.features.updates` is on (else `404`). Keeps the address of a visitor who wants a message when the
prices are known; the organiser gets a dashboard alert. Nothing is mailed. Body `{ "email": "…" }`, response `200`
`{ "ok": true }`, also for an address that is already known. Errors: `404`, `422 INVALID` (`fields.email`), `429`,
`500 INTERNAL`.

## 18. `POST /messages`

A form of the client site (contact, visit, vacancy) emailed to the organisation, through the platform's mail
provider, in the site's own look. The recipient is the organisation's contact email, else its general email; the
visitor's address (when given) becomes the `Reply-To`. Nothing a visitor typed is logged.

Request:

```json
{
  "form": "contact",
  "form_title": "Contactformulier",
  "page_url": "https://www.example.nl/contact/",
  "reply_to": "visitor@example.com",
  "visitor_name": "Jan Jansen",
  "fields": [{ "label": "Voornaam", "value": "Jan" }, { "label": "Bericht", "value": "Regel 1\nRegel 2" }],
  "style": {
    "name": "Celebrity Hajj",
    "logo_url": "https://www.example.nl/logo.png",
    "colors": { "background": "#000000", "accent": "#C5A46D", "text": "#1f2937" }
  }
}
```

| Field | Rules |
|---|---|
| `form` | `contact` \| `visit` \| `vacancy` \| `other` |
| `form_title` | 1–120 characters; the heading of the mail and the start of the subject |
| `page_url` | optional, https, ≤ 500 |
| `reply_to` | optional, valid email |
| `visitor_name` | optional, 1–120 |
| `fields` | 1–30 items: `label` 1–100, `value` 0–5000 (line breaks are kept; the text is never rendered as HTML) |
| `attachments` | optional, at most 1 file (the CV of a vacancy form); see below |
| `style` | optional; absent = the platform's default look. `name` 1–80 (sender name and subject suffix), `logo_url` https ≤ 500, `colors.background` / `accent` / `text` each `#rrggbb` |

**Attachment** (`attachments: [{ "filename": "cv.pdf", "content_type": "application/pdf", "content_base64": "…" }]`):

| Field | Rules |
|---|---|
| `filename` | 1–120 characters, no `/`, `\\` or control characters (cleaned again by the platform) |
| `content_type` | `application/pdf`, `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `image/jpeg` or `image/png` |
| `content_base64` | standard base64, at most 3 MB decoded (4 194 304 characters). The first bytes must match `content_type` (`%PDF`, OLE `D0CF11E0`, zip `PK`, `FFD8FF`, `89504E47`), else `400 VALIDATION_FAILED` with path `attachments.0.content_base64` |

A file over 3 MB answers `413 ATTACHMENT_TOO_LARGE`. Keep the whole request under Vercel's 4.5 MB body limit (3 MB is about
4.2 MB of base64 plus the fields). The file goes on the same email as a Resend attachment and the mail body lists it
("Bijlage: cv.pdf"). It is never stored; a failure logs only its type and size.

The body is strict: any other field (an organisation id) refuses it with `400 VALIDATION_FAILED`. Subject:
`<form_title> via <style.name or organisation name>` (at most 150 characters). The sent time in the mail is in
Europe/Amsterdam.

Response `202`: `{ "status": "sent" }`.

Errors: `400 VALIDATION_FAILED`, `401`/`403` (key), `413 ATTACHMENT_TOO_LARGE`, `422 MESSAGES_NOT_CONFIGURED`, `429`, `503 PROVIDER_UNAVAILABLE`
(the mail provider refused), `500 INTERNAL`. Rate limit: 5 per 15 minutes per site and visitor IP.

## 19. `POST /complete-profile/*`: the details of the travellers

After a booking the main booker gets a mail with a link to fill in everybody's details. A site in API mode can show
that form itself.

**Which page the mails link to.** The admin app has the field "Pagina voor gegevens aanvullen" per website
(`sites.complete_profile_url`, for example `https://www.example.nl/gegevens-aanvullen`). While it is filled in and the
website is active and in API mode, the booking confirmation, the booking-change mail and the reminder link to
`<address>?token=<token>`. In every other case they link to the platform's own page. `GET /config` answers the address
in `complete_profile.url` (`null` = the platform's page). Fill it in after the page is live; emptying it switches back
at once. A token works on both pages.

Rules for the page:

- **The token is a secret**: it opens passport details. Read it once, take it out of the address bar, and send it only
  in a request body to your own server, which calls these endpoints with the site key.
- No analytics, tag manager or pixel on this page; `Referrer-Policy: no-referrer`; `noindex`.
- The answers hold no document addresses, only whether a document is there.

All four endpoints are `POST` with the token in the body, and start with the same check: an unknown link, or one of
another organisation, answers `404 NOT_FOUND`; a link that was completed `410 LINK_USED`; a link that is too old
`410 LINK_EXPIRED`. Bodies are strict.

### `POST /complete-profile/open`

Body `{ "token": "…" }`. Response `200`:

```json
{
  "booking": {
    "number": "demo-travel-20261",
    "version": 4,
    "trip": { "name": "Umrah eind december", "start_date": "2026-12-22", "end_date": "2027-01-05" }
  },
  "main_booker": null,
  "persons": [
    {
      "id": "…", "is_main_booker": true, "person_type": "Volwassene", "needs_room": true,
      "first_name": "Yusuf", "last_name": "El Amrani", "email": "yusuf@example.com", "phone": "0612345678",
      "country_code": "NL", "birthdate": null, "gender": null, "nationality": null,
      "address": null, "postal_code": null, "city": null,
      "passport_number": null, "passport_expiry_date": null,
      "has_passport_document": false, "has_passport_photo": false,
      "emergency_contact_name": null, "emergency_contact_mobile": null, "emergency_contact_relationship": null,
      "medical_conditions": [], "wheelchair": null,
      "asks_spoken_languages": true, "spoken_languages": [], "room": null
    }
  ],
  "rooms": [{ "name": "2-persoonskamer", "places": 2 }],
  "extras": [{ "code": "bag", "name": "Extra bagage", "quantity": 2, "needs_assignment": true, "assignments": [] }],
  "options": {
    "nationalities": [{ "value": "Nederlandse", "label": "Nederlandse" }],
    "medical_conditions": [{ "value": "Geen medische aandoeningen", "label": "Geen medische aandoeningen" }],
    "emergency_relationships": [{ "value": "Familie", "label": "Familie" }],
    "spoken_languages": [{ "value": "nl", "label": "Nederlands" }],
    "countries": [{ "code": "NL", "name": "Nederland", "dial_code": "+31", "flag": "🇳🇱" }]
  }
}
```

- `persons`: the main booker first. After a booking change a link can cover only some persons; then `main_booker` holds
  the names, phone, address and emergency contact of the main booker, for "same as the main booker".
- `options`: send back `value`, show `label` (in the request language).
- `needs_room: false` (a baby): sleeps with the main booker, chooses no room.
- `asks_spoken_languages: false` (a baby): do not ask which languages this person speaks; leave `spoken_languages` empty.
- `rooms[].places`: how many persons can choose that room.
- `extras[].needs_assignment: false`: already divided; show it, do not send it.

### `POST /complete-profile/draft`

"Save and continue later". Body `{ "token": "…", "persons": [{ "id": "…", "first_name": "Samira", … }] }`: the fields of
a person from `open`, each optional. An empty or missing field leaves what was saved. `room` and the division of the
extras are part of `submit` only. Response `200` `{ "status": "saved" }`.

### `POST /complete-profile/upload`

`multipart/form-data`, one document of one person; it replaces an earlier one.

| Field | Rules |
|---|---|
| `token`, `person_id` | from the link and `open` |
| `kind` | `passport` (copy of the passport) \| `photo` (passport photo) |
| `file` | `passport`: PDF, JPEG, PNG or WebP, under Vercel's 4.5 MB body limit. `photo`: JPEG of exactly 200 × 200 pixels, 5–100 KB |

Convert HEIC and crop the photo in the browser. Response `200` `{ "status": "stored" }`. A wrong file answers
`400 VALIDATION_FAILED` with a sentence for the visitor and no `details`.

### `POST /complete-profile/submit`

```json
{
  "token": "…",
  "version": 4,
  "persons": [
    {
      "id": "…", "first_name": "Samira", "last_name": "El Amrani", "birthdate": "1987-11-30", "gender": "female",
      "nationality": "Nederlandse", "email": "samira@example.com", "use_main_booker_contact": false,
      "phone": "0612345678", "country_code": "NL", "address": "Voorbeeldstraat 8", "postal_code": "1012 AB",
      "city": "Amsterdam", "passport_number": "NX0000002", "passport_expiry_date": "2031-08-02",
      "emergency_contact_name": "Karim", "emergency_contact_mobile": "0698765432",
      "emergency_contact_relationship": "Familie", "medical_conditions": ["Geen medische aandoeningen"],
      "wheelchair": false, "spoken_languages": ["nl"], "room": "2-persoonskamer"
    }
  ],
  "extras": [{ "code": "bag", "assignments": [{ "person_id": "…", "quantity": 2 }] }]
}
```

| Field | Rules |
|---|---|
| `version` | `booking.version` of `open` |
| `persons` | every person of the link, exactly once, all fields filled in. For "same address" or "same emergency contact" send the main booker's values |
| `use_main_booker_contact` | `true` for a fellow traveller without an own email address (a child, an older person): they use the main booker's app login. Send the main booker's `phone` and `country_code` and leave `email` out |
| `email` | required otherwise, and different for every person |
| `gender` | `male` \| `female` |
| `spoken_languages` | at least one with `asks_spoken_languages`; the first is the main language |
| `room` | `rooms[].name`; required with `needs_room`, at most `places` persons per room |
| `extras` | every extra with `needs_assignment`, divided in full |

Response `200` `{ "status": "completed", "booking_number": "…" }`. The travellers get their app login by mail; the link
is used from then on.

Errors, next to the ones of the link: `400 VALIDATION_FAILED` with `details` (`persons.1.room`,
`persons.1.passport_document` = no copy uploaded), `409 BOOKING_VERSION_CONFLICT` (the booking changed while the form was
open: save a draft and open the form again), `PASSPORT_PHOTO_MISSING` (`booking_pilgrim_ids`: the persons without a
photo), `SPOKEN_LANGUAGE_REQUIRED` / `_INVALID` / `_NOT_OFFERED`, `QUANTITY_SUM_MISMATCH` and the other extras refusals.

## 20. `POST /hajj/package/*`: the customer's personal Hajj page

After the pre-registration (§16) the organisation asks the customer by mail in two steps: did you buy a package (step
1), and later the details of all travellers (step 2). The link in each mail opens a personal page: the platform's `/hadj/<org>/<season>/pakket`, or your own page that
uses these five endpoints.

**Which screen to show** (`registration.step` of every answer while `state` is `open`):

| `step` | Screen |
|---|---|
| `package_check` | "Did you buy a package?" Yes, with package and number of persons: `report`. No: `no-package`. With `status: "no_package"` the customer answered no and can still change to yes |
| `choice` | Step 1 is answered with yes. Ask whether to go on now or later. Now: show the details form. Later: say that the organisation will ask for the details. Nothing is sent |
| `details` | The details form without the package: `save` |

**Which page the mails link to.** The admin app has one field per website for it (`sites.hajj_package_url`): an
absolute URL containing `{season}` exactly once, for example `https://www.example.nl/hadj/{season}/pakket`. While it is
filled in and the website is active and in API mode, the mails link to `<address>?token=<token>` with the season slug
filled in; otherwise they link to the platform's page. A token works on both pages.

Rules for the page:

- **The token is a secret**: it opens passport details. Read it once, take it out of the address bar, keep it at most in
  `sessionStorage`, and send it only in a request body to your own server, which calls these endpoints with the site key.
- No analytics, tag manager, pixel or session recording on this page; `Referrer-Policy: no-referrer`; `noindex`.
- The answers hold no storage addresses and no document contents, only whether a document is there.

All five endpoints are `POST` with the token in the body. Each starts with the same check: an unknown or expired link, a
link of a cancelled registration, a registration of another organisation or an organisation with the Hajj module off
answers `404 NOT_FOUND` (`{ "code": "NOT_FOUND", "error": "Not found." }`). The `error` sentences of the other codes
follow `Accept-Language`, else the organisation's `default_locale`, else Dutch; code on `code`. Bodies are strict.

| Status | `code` | Endpoints | Extra |
|---|---|---|---|
| 400 | `VALIDATION_FAILED` | all: the body does not fit; `save` and `upload`: a refused value or file | `details: [{ "path", "message" }]` |
| 404 | `NOT_FOUND` | all | — |
| 409 | `REGISTRATION_CONVERTED` | `report`, `save`, `upload`, `no-package` | — |
| 409 | `PACKAGE_ALREADY_REPORTED` | `report`: other values than before; the same values are fine | — |
| 409 | `PACKAGE_NOT_REPORTED` | `save` without `package_id` | — |
| 409 | `PERSON_COUNT_MISMATCH` | `save`: another number of travellers than `reported_person_count`; open again | — |
| 409 | `DUPLICATE` | `save` | `details`: the field of the traveller, see below |
| 429 | `RATE_LIMITED` | all (table in §1) | `retry_after_seconds` + `Retry-After` |
| 500 | `INTERNAL` | all (logged and alerted) | — |

### `POST /hajj/package/open`

Body `{ "token": "…" }`. Response `200`, while the registration is open:

```json
{
  "state": "open",
  "season": { "slug": "hadj-2027", "label": "Hadj 2027", "expected_start_date": "2027-05-10", "max_persons": 6 },
  "organization": { "name": "Demo Travel", "email": "info@demotravel.nl", "phone": "+31 20 000 0000" },
  "registration": {
    "registration_number": "HAJJ-2027-00984",
    "status": "package_bought",
    "step": "details",
    "package_id": "2b1d0e7a-5b7f-4a8e-9f2c-6a1d3c4b5e60",
    "room_type": "4-persoons",
    "nusuk_reference": "NSK-55012",
    "has_nusuk_confirmation": true,
    "contact": { "first_name": "Yusuf", "last_name": "El Amrani", "email": "yusuf@example.com", "phone": "0612345678" },
    "address": {
      "street": "Voorbeeldstraat", "house_number": "8", "postal_code": "1012 AB", "city": "Amsterdam",
      "country_code": "NL"
    },
    "emergency": { "name": "Karim El Amrani", "phone": "0698765432", "relationship": "Broer" },
    "max_persons": 6,
    "reported_person_count": 2,
    "package_reported_at": "2027-01-10T09:00:00+00:00",
    "details_requested_at": "2027-01-11T08:00:00+00:00",
    "details_submitted_at": "2027-01-12T10:15:00+00:00",
    "submitted_at": "2027-01-12T10:15:00+00:00",
    "customer_updated_at": "2027-01-14T18:40:00+00:00"
  },
  "persons": [
    {
      "id": "0c8b1f62-3f43-4e0e-8d0e-2a4a4f9e7a11", "sort_order": 0, "outside_count": false,
      "is_main_applicant": true,
      "person_type": "adult", "relationship": null, "first_name": "Yusuf", "last_name": "El Amrani", "gender": "male",
      "date_of_birth": "1980-03-02", "nationality": "NL", "email": "yusuf@example.com", "phone": "0612345678",
      "nusuk_account_email": "yusuf@example.com", "passport_number": "NX0000001",
      "passport_expiry_date": "2031-08-02", "room_type": null, "has_passport_copy": true, "has_photo": true,
      "passport_valid": true
    },
    {
      "id": "6f0a5d5a-7b51-4a0b-9d0c-51a7b0f1b8d2", "sort_order": 1, "outside_count": false,
      "is_main_applicant": false,
      "person_type": "child", "relationship": "child", "first_name": "Aya", "last_name": "El Amrani",
      "gender": "female", "date_of_birth": "2015-06-30", "nationality": "NL", "email": null, "phone": null,
      "nusuk_account_email": null, "passport_number": "NX0000002", "passport_expiry_date": "2027-08-01",
      "room_type": null, "has_passport_copy": false, "has_photo": false, "passport_valid": false
    }
  ],
  "packages": [
    {
      "id": "2b1d0e7a-5b7f-4a8e-9f2c-6a1d3c4b5e60", "name": "Comfort", "nusuk_package_name": "Kidana 12",
      "category": null, "room_types": ["2-persoons", "4-persoons"], "sort_order": 0, "is_active": true
    }
  ],
  "missing": [
    { "code": "PERSON_FIELD_MISSING", "person_id": "6f0a5d5a-7b51-4a0b-9d0c-51a7b0f1b8d2", "field": "passport_copy" },
    { "code": "PERSON_FIELD_MISSING", "person_id": "6f0a5d5a-7b51-4a0b-9d0c-51a7b0f1b8d2", "field": "photo" },
    { "code": "PASSPORT_NOT_VALID", "person_id": "6f0a5d5a-7b51-4a0b-9d0c-51a7b0f1b8d2" }
  ]
}
```

After the organisation placed the registration on a trip:

```json
{
  "state": "converted",
  "season": { "slug": "hadj-2027", "label": "Hadj 2027", "expected_start_date": "2027-05-10", "max_persons": 6 },
  "organization": { "name": "Demo Travel", "email": "info@demotravel.nl", "phone": "+31 20 000 0000" },
  "registration_number": "HAJJ-2027-00984",
  "trip": { "name": "Hadj 2027", "start_date": "2027-05-10", "end_date": "2027-06-02" }
}
```

`trip` is `null` when the trip is not known.

- `registration.status`: `new` (nothing filled in yet) \| `package_bought` \| `no_package`.
- `persons`: the main applicant first. `person_type`: `adult` \| `child` \| `baby`; `relationship`: `self` \| `partner`
  \| `child` \| `parent` \| `sibling` \| `other` \| `null`; `gender`: `male` \| `female` \| `null`; `nationality` and
  `address.country_code`: ISO 3166-1 alpha-2.
- `persons[].sort_order`: the place of the traveller, 0 = the main applicant. A companion that was saved with
  `"submit": false` can have empty names, gender and passport number.
- `persons[].outside_count`: `true` for a companion beyond `reported_person_count` (the organisation lowered the number,
  or the customer reported fewer persons). Do not show a form for them; say that they are not taken along.
- `has_passport_copy`, `has_photo`, `has_nusuk_confirmation`: the file is stored. There is no way to read it back.
- `passport_valid`: `false` = the passport expires too early for the season; `null` = no expiry date yet. Show a
  warning on `false`; **do not compute the rule yourself**. It never blocks saving.
- `packages`: what can be chosen (the chosen one stays listed even when the organiser switched it off).
  `room_types`: `1-persoons` \| `2-persoons` \| `3-persoons` \| `4-persoons`.
- `max_persons`: the most persons of one registration, the main applicant included.
- `missing`: what is not complete yet, for the "still missing" list. An item can have a `sort_order`. Treat an unknown `code` as "something is missing".

| `code` | `person_id` | `field` |
|---|---|---|
| `PACKAGE_MISSING` | — | — |
| `NUSUK_REFERENCE_MISSING`, `NUSUK_CONFIRMATION_MISSING`, `NUSUK_ACCOUNT_EMAIL_MISSING` | — | — |
| `ADDRESS_MISSING` | — | `street` \| `house_number` \| `postal_code` \| `city` |
| `EMERGENCY_CONTACT_MISSING` | — | `name` \| `phone` \| `relationship` |
| `PERSON_FIELD_MISSING` | yes | `first_name` \| `last_name` \| `gender` \| `date_of_birth` \| `nationality` \| `passport_number` \| `passport_expiry_date` \| `passport_copy` \| `photo` \| `room_type` |
| `PASSPORT_NOT_VALID` | yes | — |
| `COMPANION_MISSING`: nothing is known yet of the companion at place `sort_order` | — | — |
| `COMPANION_OUTSIDE_COUNT`: see `outside_count` | yes | — |

### `POST /hajj/package/report`

Step 1, answered with yes. Response `200`: the object of `open`.

```json
{ "token": "…", "package_id": "2b1d0e7a-5b7f-4a8e-9f2c-6a1d3c4b5e60", "person_count": 3 }
```

`person_count` includes the main applicant: 1 to `max_persons`. `400 VALIDATION_FAILED` `details[].path`: `package_id` or
`person_count`.

### `POST /hajj/package/save`

Step 2. Saves the whole form; incomplete data is accepted. Response `200`: the object of `open`.

**The number of travellers is fixed.** Show exactly `reported_person_count - 1` companions, without a way to add or
remove one, and fill each place with the person of that `sort_order`. The place in `companions` is the place of the
traveller. Handing in another number answers `409 PERSON_COUNT_MISMATCH`; the customer changes the number through the
organisation.

With `"submit": false` the data is kept without handing it in: the organisation is not told and its reminders go on.
The companions may then be incomplete or fewer than reported, never more.
Left out or `true` hands it in.

**Old body:** with `package_id` this endpoint still saves both steps at once, as before the two steps. It will be
removed; use `report` first and leave `package_id` out.

```json
{
  "token": "…",
  "submit": true,
  "room_type": "4-persoons",
  "nusuk_reference": "NSK-55012",
  "nusuk_confirmation_path": "0c8b1f62-3f43-4e0e-8d0e-2a4a4f9e7a11/nusuk_confirmation_1799000000000.pdf",
  "main_applicant": { "passport_number": "NX0000001", "date_of_birth": "1980-03-02", "nationality": "NL",
                      "passport_expiry_date": "2031-08-02", "nusuk_account_email": "yusuf@example.com", "room_type": null },
  "address": { "street": "Voorbeeldstraat", "house_number": "8", "postal_code": "1012 AB", "city": "Amsterdam",
               "country_code": "NL" },
  "emergency": { "name": "Karim El Amrani", "phone": "0698765432", "relationship": "Broer" },
  "companions": [
    {
      "id": "6f0a5d5a-7b51-4a0b-9d0c-51a7b0f1b8d2", "person_type": "child", "relationship": "child",
      "first_name": "Aya", "last_name": "El Amrani", "gender": "female", "passport_number": "NX0000002",
      "date_of_birth": "2015-06-30", "nationality": "NL", "passport_expiry_date": "2027-08-01", "phone": "",
      "room_type": null, "passport_path": "new-1/passport_1799000000001.jpg",
      "photo_path": "new-1/pasfoto_1799000000002.png"
    }
  ]
}
```

| Field | Rules |
|---|---|
| `token`, `companions` | required. The minimum to save |
| `submit` | `true` (default) \| `false` |
| `companions` | the **complete** list of fellow travellers: `reported_person_count - 1` of them when handing in |
| `companions[].id` | the id from `open` for a stored traveller; leave it out for a new one |
| `companions[].person_type` | required: `adult` \| `child` |
| `companions[].first_name`, `last_name`, `gender`, `passport_number` | required when handing in, empty or left out with `"submit": false`. Passport number: 5–20 letters and digits (spaces are removed) |
| `companions[].email` | leave it out or empty for a child or an elderly person without own e-mail. **Never copy the main applicant's** |
| `companions[].phone` | may be empty |
| `main_applicant` | only `passport_number`, `date_of_birth`, `nationality`, `passport_expiry_date`, `nusuk_account_email`, `room_type`, `passport_path`, `photo_path`. Name, gender, e-mail and phone of the main applicant cannot be changed here |
| `main_applicant.passport_number` | can be `null` in the answer: the organisation may register someone before the number is known. Show it as a field, filled with what is known. Sent when handing in, it must be a passport number; with `"submit": false` it may be empty |
| dates | `YYYY-MM-DD` |
| `room_type` | one for everybody: `room_type`, and `room_type: null` on the persons. Per person: `room_type: null` and one on `main_applicant` and each companion. Every value must be offered by the package |
| `…_path` | a reference answered by `upload` |

**E-mail of a traveller:** one without an e-mail address is linked to the main applicant's account when the
organisation converts the registration, so the applicant sees their trip in the app. Your page should require an
address for an adult traveller, or an explicit "no own e-mail address" choice, although the API accepts a traveller
without one.

**Keep or clear:** a field that is left out keeps its stored value; `null` or `""` clears it. A file is never cleared:
leaving its reference out (or sending `""`) keeps the stored file. A stored passport number of the main applicant is
never cleared either.

`400 VALIDATION_FAILED` `details[].path`: a body path (`companions.0.first_name`, `main_applicant.date_of_birth`), or
for checks against the stored data `package_id` (no longer offered), `room_type` (not part of the package),
`companions` (too many, or a type that is not allowed) or `…_path` (unknown reference). `409 DUPLICATE`:
`error` names the traveller and the number, `details[].path` is `companions.0.passport_number` or
`main_applicant.passport_number` with the sentence for that field. It never says who else has the number. Two saves at
the same moment can answer the plain path `passport_number`; a Nusuk e-mail answers `nusuk_account_email`.

### `POST /hajj/package/upload`

`multipart/form-data`, one file of one person. Response `200` `{ "path": "<reference>" }`. Nothing changes until the
reference is sent with `save`.

| Field | Rules |
|---|---|
| `token` | from the link |
| `person_key` | the person's `id`, or for a traveller that is not saved yet a key you make up (`[A-Za-z0-9._-]`, 1–64 characters, not `.` or `..`). For the Nusuk confirmation use the main applicant's `id` |
| `kind` | `passport` \| `pasfoto` \| `nusuk_confirmation` |
| `file` | `passport`: JPEG, long side at most 1200 px, at most 1 MiB. `pasfoto`: PNG of exactly 480 × 640 px, at most 1 MiB. `nusuk_confirmation`: PDF, JPEG or PNG, at most 4 MiB |

Crop and convert the photos in the browser (the platform's photo tool makes exactly these formats). A file that does
not fit answers `400 VALIDATION_FAILED` with `details: [{ "path": "file", "message": "…" }]`.

### `POST /hajj/package/no-package`

Body `{ "token": "…" }`: "I did not buy a package (with this organisation)". Ask for a confirmation first. Response
`200`: the object of `open` with `registration.status: "no_package"`. The customer can still save a package afterwards.

## 21. `POST /account/*`: the account pages of the company's own app

A company with its own app has its own logins. The links in their mails (reset password, activation, e-mail change)
open pages on the company's website, and those pages use these nine endpoints. They only work for a site whose company
has an own app that is active (switched on); else every one of them answers `403 ACCOUNT_PAGES_UNAVAILABLE`. A token only works
on the site of the app its login belongs to: any other token, also a Rihlaah one, reads as unknown (`404 INVALID_LINK`).

These endpoints need the backend of the account pages (card #819). Until it is deployed in an environment, every one of
them answers `403 ACCOUNT_PAGES_UNAVAILABLE` there, also for a company with an active app.

When several companies share one app, a login belongs to the app and not to one of the companies. The site of each of
them then acts for all logins of that app: with its key a visitor can also ask a reset mail for a customer of a sister
company.

### Which address the mails link to

The admin app has one field per app, "Accountpagina's" (`client_apps.account_pages_url`): an https address that is a
**prefix**, for example `https://www.example.nl/account`. The mails append these fixed paths, with the token in the
**fragment**: `https://www.example.nl/account/activeren#token=…`. A browser never sends the fragment to a server, so the
token stays out of the request logs of your host and of any proxy in front of it.

Read the token in the browser: first from the fragment (`#token=…`), else from the query (`?token=…`). Links that were
mailed before this rule have the query form. Keep accepting both; no end date is set.

| Path | Mail | Token lifetime |
|---|---|---|
| `/forgot-password` | (no token; the page a visitor opens to ask for a mail) | — |
| `/reset-password` | reset password, sign-in blocked | 30 minutes |
| `/activeren` | activate the account | 14 days |
| `/e-mail-bevestigen` | confirm a new address | 60 minutes |
| `/e-mail-herstellen` | undo an address change | 7 days |

While the field is empty, no such mail is sent to the app's logins. There is no fallback to Rihlaah's pages. Fill it in
when the five pages are live.

### Page rules

- **Server-side calls only.** The browser talks to your server; your server calls these endpoints with the site key.
- **The token is a secret.** Read it from the address once (fragment, else query) and remove **both** from the address
  bar before anything else loads. Send it only in a request body. Never log it, never put it in a redirect or another address.
- `noindex`, `Referrer-Policy: no-referrer`.
- No analytics, tag manager, pixel or other third-party request on these pages. The only exception is the captcha
  widget.
- Send `X-Rihlaah-Visitor-IP` with the visitor's address, taken from your hosting platform's trusted header. Without a
  valid IPv4 or IPv6 address the call is refused (`400 VISITOR_IP_REQUIRED`): there is no shared limit for a site.
- **Captcha:** Cloudflare Turnstile. Show the widget on the request-reset page, and on the activation page when you
  offer "send a new link" (or show it once an answer is `CAPTCHA_REQUIRED` / `CAPTCHA_FAILED`). Send its response as
  `captcha_token`. The widget's site key is an environment value of your site; the site's host name has to be allowed on
  the widget. A response can be used once: reset the widget after every call. Check before you go live that the site
  key is set: without it a visitor who has to pass the captcha cannot go on.
- Do not tell the visitor more than the answer says: a "forgot password" page always says that a mail was sent **if**
  the address is known.
- After activation or a reset, offer "open the app" (`<link_scheme>://login`) and the store links of `app`. Both store
  links and the scheme can be `null`: show nothing for a missing one.

### Errors of these endpoints

Next to `SITE_KEY_INVALID`, `SITE_API_DISABLED`, `VALIDATION_FAILED` and `INTERNAL` (§1). The `error` sentence is
English except for `RATE_LIMITED`; code on `code`.

| Status | `code` | When | Extra fields |
|---|---|---|---|
| 400 | `VISITOR_IP_REQUIRED` | `X-Rihlaah-Visitor-IP` is missing or not an IP address | — |
| 403 | `ACCOUNT_PAGES_UNAVAILABLE` | The company has no own app, the app is not active, or the backend is not deployed yet. Show a neutral "not available" page | — |
| 404 | `INVALID_LINK` | Unknown or malformed token, or a token of another app | — |
| 410 | `LINK_EXPIRED` | The link is too old, or a newer one replaced it | — |
| 410 | `LINK_USED` | The link was used | `activation/validate` only: `app_only`, `app` |
| 409 | `TOKEN_STILL_VALID` | `activation/resend` with a link that still works | — |
| 409 | `ALREADY_ACTIVATED` | `activation/resend` for an account that is active already | `app` |
| 409 | `CHANGE_NOT_POSSIBLE` | E-mail change: nothing could be changed (for example the address was taken or changed again meanwhile) | — |
| 422 | `WEAK_PASSWORD` | The password does not meet the rule | `problems`: any of `too_short` (under 8 characters), `too_long` (over 72 bytes), `missing_uppercase`, `missing_lowercase`, `missing_digit`, `missing_symbol`, `leaked` (known from a data leak). Can be empty |
| 422 | `SAME_PASSWORD` | A reset to the password the account has now | — |
| 428 | `CAPTCHA_REQUIRED` | Too many tries without a captcha: show the widget and send again with `captcha_token` | — |
| 428 | `CAPTCHA_FAILED` | The captcha was not accepted: reset the widget | — |
| 429 | `RATE_LIMITED` | Too many calls of this visitor, or of the site as a whole (below) | `retry_after_seconds` (+ `Retry-After`) |
| 503 | `SERVICE_UNAVAILABLE` | The account service did not answer, or a mail could not be sent. Try again later | — |

Limits are per site and visitor IP (table in §1). The account service also limits by the visitor IP, so the visitor's
own address matters.

**Limits of the site as a whole**, counted over all visitors, whatever addresses the site sends:

| Calls | Limit |
|---|---|
| All `/account/*` calls together | 1500 in 15 minutes |
| `forgot-password` | 100 in 15 minutes, 1000 in 24 hours |
| `activation/resend` | 100 in 15 minutes, 1000 in 24 hours |
| `reset-password` (without `/validate`) | 100 in 15 minutes, 1000 in 24 hours |
| `email-change/confirm` | 100 in 15 minutes, 1000 in 24 hours |
| `email-change/undo` | 100 in 15 minutes, 1000 in 24 hours |

The last five are the endpoints that can cause a mail; each has its own count. A call refused by the limit of its
visitor does not count here. A site at a limit gets the same `429 RATE_LIMITED`; with the 24-hour limit
`retry_after_seconds` can be hours. Rihlaah's staff get an alert, because a website in normal use does not come near
these numbers: it can mean that the site key leaked. The counts are per site key: after you replace a key, the new
key starts at zero and the old key's counts end with it, so revoke a leaked key at once. Tell Rihlaah before you ask
all your customers at once to set a new password.

### The `app` object

```json
{ "android_store_url": "https://play.google.com/store/apps/details?id=…", "ios_store_url": null, "link_scheme": "nl.example.app" }
```

### `POST /account/forgot-password`

Body `{ "email": "…", "captcha_token": "…", "locale": "nl" }` (`captcha_token` and `locale` optional; `locale` is
accepted and not used yet). Response `200` `{ "status": "accepted" }`.

The answer is the same for a known address, an unknown one, an account that gets no mail and a failure of the account
service (also when its captcha check is down), and takes at least one second. Only `RATE_LIMITED`, `CAPTCHA_REQUIRED` and `CAPTCHA_FAILED` differ (and the
errors of the site key, the visitor IP and `ACCOUNT_PAGES_UNAVAILABLE`, which do not depend on the address). The account
service itself sends at most 3 mails per address and takes at most 5 requests per visitor in 15 minutes, silently.

### `POST /account/reset-password/validate`

Body `{ "token": "…" }`. Response `200` `{ "status": "valid" }`; else `INVALID_LINK`, `LINK_EXPIRED` or `LINK_USED`.
Never uses the link up.

### `POST /account/reset-password`

Body `{ "token": "…", "password": "…" }`. Response `200` `{ "status": "password_set", "app": {…} }`. The link is used up
and every session of the account ends. `WEAK_PASSWORD` and `SAME_PASSWORD` leave the link usable.

### `POST /account/activation/validate`

Body `{ "token": "…" }`. Response `200`:

```json
{ "status": "valid", "display_name": "Samira", "app_only": true, "app": { "android_store_url": "…", "ios_store_url": "…", "link_scheme": "…" } }
```

`display_name` can be `null`. `app_only`: the account is used in the app only. Else `INVALID_LINK`, `LINK_EXPIRED`
(offer a new link with `resend`) or `LINK_USED` (already active: offer the app). Never uses the link up.

### `POST /account/activation`

Body `{ "token": "…", "password": "…" }`. Response `200` `{ "status": "activated", "app": {…} }`. `WEAK_PASSWORD` leaves
the link usable.

### `POST /account/activation/resend`

Body `{ "token": "…", "captcha_token": "…" }` (`captcha_token` optional), with the **expired or replaced** token of the
link. Mails a new link. Response `200` `{ "status": "sent", "expires_at": "2027-01-08T10:00:00+00:00" }`
(`expires_at` can be `null`).

### `POST /account/email-change/validate`

Body `{ "token": "…", "purpose": "confirm" }` (`/e-mail-bevestigen`) or `"undo"` (`/e-mail-herstellen`). Response `200`
`{ "status": "valid" }`; else `INVALID_LINK`, `LINK_EXPIRED` or `LINK_USED`.

### `POST /account/email-change/confirm` and `/account/email-change/undo`

Body `{ "token": "…" }`, on the visitor's button press (never on page load: mail scanners open links). Response `200`
`{ "status": "confirmed" }` or `{ "status": "undone" }`. Every session of the account ends.

## 22. `POST /passport-update/*`: a new passport for a traveller

A traveller whose passport expires too soon for a trip gets a mail with a link to fill in the new passport (card #838).
A site in API mode can show that page itself.

**Which page the mails link to.** The admin app has the field "Pagina voor paspoort bijwerken" per website
(`sites.passport_update_url`, for example `https://www.example.nl/paspoort-bijwerken`). The mails link to
`<address>#token=<token>` while the company's **own app is active**, the website is active and in API mode, and the
field is filled in. In every other case, and when this cannot be read, they link to the platform's own page. It is
decided for every mail: the first one, a resend by the organiser, a reminder, and the new link after a refused passport.
Fill the field in after the page is live. A token works on both pages, before and after a switch; these endpoints do not
ask for an active app.

Rules for the page:

- **The token is a secret**: it replaces a passport. Read it once in the browser from `#token=`, else from `?token=`,
  take it out of the address bar, and send it only in a request body to your own server, which calls these endpoints
  with the site key. Never log it.
- No analytics, tag manager or pixel on this page; `Referrer-Policy: no-referrer`; `noindex`; `Cache-Control: no-store`.
- Ask only for the number, the expiry date and the copy. The API never answers a stored number or date.

Both endpoints check the link first: an unknown link, or one of another organisation, answers `404 NOT_FOUND` (the same
answer, whatever the state of that link); then `410 LINK_REPLACED` (a newer link replaced it), `410 LINK_USED` (the
passport was updated with it) or `410 LINK_EXPIRED`. Bodies are strict.

### `POST /passport-update/open`

Body `{ "token": "…" }`. Changes nothing. Response `200`; both names can be `null`:

```json
{ "status": "valid", "first_name": "Samira", "company_name": "Demo Travel" }
```

### `POST /passport-update/submit`

`multipart/form-data`, every field exactly once:

| Field | Rules |
|---|---|
| `token` | from the link |
| `passport_number` | 1 to 50 characters |
| `passport_expiry_date` | an existing date, `YYYY-MM-DD` |
| `file` | copy of the passport: PDF, JPEG, PNG or WebP, not empty. **Send at most 4 MiB**: Vercel refuses a body above 4.5 MB with a `413` that is not our JSON |

Convert HEIC and make a large photo smaller in the browser. Response `200` `{ "status": "updated" }`; the link is used from
then on. A wrong field answers `400 VALIDATION_FAILED` with the name of the field in `details[].path`; `file` also when
the content of the file is not what its type says.

A passport that expires too soon as well answers `422`, and nothing is saved:

```json
{
  "code": "PASSPORT_STILL_INSUFFICIENT",
  "error": "…",
  "trips": [{ "name": "Umrah eind december", "required_until": "2027-06-22" }],
  "new_link_sent": true
}
```

Treat this link as dead from then on. `new_link_sent: true`: the traveller got a mail with a new link. `false`: they have
to ask the organisation for one.
