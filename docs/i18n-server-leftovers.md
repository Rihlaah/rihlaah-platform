# i18n: server texts and leftovers (card #703)

Companion to `docs/i18n.md`. It covers what the dashboard side of the platform answers in the language of the
request, and what was left on purpose. Dutch without a language signal is byte-identical to before the card: the
nl catalog value equals the old literal.

## 1. How a server text reaches the language of the request

- Catalog group: `common.server` (`src/lib/i18n/messages/{nl,en,ar}/common.json`, last key). Sub-groups: `upload`,
  `access`, `organizers`, `errors`, `required`, `messages`, `amendment`, `pilgrimActions`, `proxy`.
- Helpers (`src/lib/i18n/server/`):
  - `serverMessage(key, values?)` and `appMessage(fullKey, values?)` in `server-messages.ts`: the text in the
    language of the current request. Outside a request they fall back to Dutch (`dutchText`).
  - `getUploadTexts()` and `localizeUploadMessage()` in `upload-messages.ts`: the texts of the upload routes and the
    validation errors thrown by the upload services.
  - `localizePilgrimActionResult()` in `pilgrim-action-messages.ts`: the server actions on a pilgrim (resend the
    passport link, change status, make independent) keep their Dutch sentences; the action maps each one to its
    catalog key. A sentence that is not in the catalog (a raw technical error) passes through unchanged.
  - `validateBodyInRequestLanguage(schema, body)` (`src/lib/helpers/api-validation.ts`): the dashboard refusal of a
    body. Field messages that are known pilgrim or common messages are translated; the rest stay as the schema says.
  - `proxyLocaleOf()` / `proxyTranslator()` (`src/lib/i18n/proxy-messages.ts`): the proxy reads only the `auth` and
    `common` catalogs of the three languages, not the whole catalog.
- The request language is decided as in `docs/i18n.md` section 1: cookie, `x-app-locale`, `Accept-Language`, then
  Dutch for a request with no signal at all.
- Guard errors (`OrgAccessError` and the `guardOrganizer` refusals) are localised where they are thrown, so no route
  needed to change to pass them on.

## 2. Tests that guard it

- `tests/api/upload/upload-request-language.test.ts`: every upload route, Dutch / `en` / `ar`, and the check that a
  message is not translated twice.
- `tests/api/server-messages-request-language.test.ts`: the dashboard route groups.
- `tests/unit/lib/i18n/server-messages-keys.test.ts`: every key used in code exists in the three catalogs.
- `tests/unit/lib/i18n/pilgrim-action-messages.test.ts`, `tests/unit/lib/helpers/api-validation-language.test.ts`,
  `tests/unit/middleware-request-language.test.ts`, `tests/unit/lib/i18n/name-list-leftovers.test.ts`,
  `tests/unit/components/dashboard/typed-content-direction.test.tsx`.

## 3. Edge functions: when to send `x-app-locale`

A call from the browser to an edge function can only send the header when that function's CORS rules allow it.
Allowed on the card's backend branch: `booking-refund-credit`, `cancel-booking`, `export-airline-namelist`,
`export-room-list`, `organizer-payment-create`, `organizer-trip-booking-settings`, `payment-checkout`. All of them
get `appLocaleHeaders()` from a client call. A browser call to any other function must not send it until that
function allows it and answers in the language. Server-side calls (route handlers, services) are not subject to CORS
and send `x-app-locale` through `resolveRequestAppLocale()` (see `amendment-edge-client.ts`).

Browser calls that still need backend CORS plus translation first: `organizer-bookings-list`,
`organizer-booking-detail`, `organizer-settings-booking`, `document-upload`, `payment-status`, the auth and
activation function calls (`auth-function-call.ts`, `activation-api.ts`).

## 4. `dir="auto"` on typed content

Text an organiser types can be Arabic or Dutch whatever the screen language is, so the element that shows or edits
it follows its own text: pilgrim notes and booking notes (display, and the note text area), the notification text
(`meldingen`), activity name and description (schedule, edit modal), trip name and hotel name on the trip page,
medical conditions (pilgrim page, new pilgrim, guide pages), the booking welcome text (display and edit), the
cancel reason, and the text of a feedback answer.

## 5. Left technical on purpose

- `src/app/api/internal/*` (admin-secret gated, called by the backend) and `src/app/api/cron/*`: not user facing.
- `import/bookings`: development only (404 in production).
- `documents/view`: the client maps the answer by `code` (`resolveErrorMessage`).
- Amendment refusal sentences: already localised at display (`localizeAmendmentMessage`).
- Client hook fallbacks such as "Upload mislukt" in `src/hooks/queries/*`: client code, used only when the server
  sends no body.
- Proxy `{ error: 'Forbidden', reason }` answers: technical, the client uses the status and `reason`.
- Zod messages whose `details` no screen shows (`trip.schema`, `makeIndependentSchema`).
- `formatTripGuideNames` (trips list "Begeleiders" cell) is computed in the server service and joins with ", ";
  it needs the request language to use the Arabic comma.

## 6. Dashboard QA round (2026-12-14)

- **Language after sign-in.** `syncLocaleAfterSignIn` answers the choice the cookie now follows (`'automatic'`, a code, or
  `null` when skipped). `useLoginHandlers` remembers whether that language differs from the one on screen
  (`languageChanged`, `src/lib/services/locale/sign-in-navigation.ts`); when it does, every path after sign-in (normal,
  admin picker, second factor, organisation chooser, `next` target) opens the page with `window.location.assign`, because
  a client navigation keeps the root layout and its messages. Unchanged language = the same `router.push` as before.
- **Missing keys.** `tests/stubs/intl-wrapper.tsx` throws on any next-intl error, so a render test fails on a missing key.
  `tests/unit/lib/i18n/translator-keys-exist.test.ts` checks every literal `translate('key')` (and `` `group.${slug}` ``)
  against the nl catalog under the namespace of its translator; `label-helper-keys.test.ts` checks every key a helper
  returns (`entityStatusKey`, `bookingStatusKey`, ...) in nl, en and ar and the namespace at each call site. A helper
  whose keys are relative to a fixed namespace exports it (`ORGANIZATION_LABEL_NAMESPACE`).
- **Date ranges.** `formatDateRangeText` (`src/lib/i18n/format.ts`) puts `common.dateRange` between two formatted dates
  and isolates each date left-to-right in Arabic. The trip card and the room-list chooser use it.
- **Hijri date.** Dutch shows the text of the date service. English and Arabic are written from the day-month-year string
  of the same answer with `organization.dashboard.hijri` (month names in the catalog); `hijriApiDate` is kept next to
  `hijriDate` in localStorage.
- **Left as is.** The invoice page keeps the Dutch invoice document (Product / Aantal / Prijs / Totaal, "Kamer",
  "Extra", "Korting"), as the invoice PDF does. `GuideHeader` and `PilgrimHeader` have no importer (dead code).
  The pilgrim visa block and the visa board print their range as one isolated `dd-mm-yyyy – dd-mm-yyyy`.
