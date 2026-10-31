# Demo Travels checkout template (`demo-travels`)

The second custom checkout template: the look of www.demotravel.nl (Cinzel headings, Work Sans
body, warm cream background with a soft haze, frosted beige cards, gold pill buttons). It covers
the booking page, the booking-success page and the failed-payment (cancel) page.

It is not related to the `celebrity-holidays-hadj` key, whose `CelebrityHolidaysHadj*` components under
`src/components/booking/templates/` render the Celebrity Holidays Hadj look.

## Selecting and previewing

- An organization gets it by choosing **Demo Travels (demotravel.nl)** as the checkout template
  in the organizer booking settings (`organization_booking_settings.checkout_template =
'demo-travels'`).
- Any registered template can be previewed without changing the setting by adding
  `?checkout_template=demo-travels` to `/book/<org>/<trip>`, `/booking/success?booking_id=…` or
  `/booking/cancel?booking_id=…`.

## Where the code lives

- Components: `src/components/booking/templates-demo-travels/` (`DemoTravels*.tsx`).
- Registration: `src/components/booking/templates/TemplateRegistry.tsx` (booking, success and
  cancel maps). The picker label lives in rihlaah-admin `src/lib/checkout-templates.ts`: only an
  admin chooses an organization's template, on the admin portal (`/organisaties/[id]`).
- The booking page runs on the shared booking engine (`useBookingFormState`,
  `useBookingHandlers`, `calculateBookingPrices`, `useBookingAnalytics`); the pages, not the
  template, render `OrgAnalytics` and the purchase tracker.

## Screenshots

Captured on 2026-10-16 from a local development build with the local seed data. The
organizations, trips, bookings, logos and contact details shown are local sample fixtures, not a
real customer's data (one sample organization happens to use another organization's logo). The
small round badges at the left and right edges are the Next.js development overlay.

| File                        | What it shows                                    |
| --------------------------- | ------------------------------------------------ |
| `booking-step1-desktop.png` | Booking page, step 1 (persons, rooms, extras)    |
| `booking-step2-desktop.png` | Booking page, step 2 (main booker, payment)      |
| `booking-mobile.png`        | Booking page, step 1 at 390px                    |
| `success-desktop.png`       | Booking-success page (Boekingsoverzicht)         |
| `cancel-desktop.png`        | Failed-payment page with the payment retry       |
