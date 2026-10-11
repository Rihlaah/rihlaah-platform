# Booking pricing engine

Pure pricing helpers used by the public booking page and the server-side
booking create service.

## Mirrored into rihlaah-admin (Card #282)

The following files are copied **verbatim** into `rihlaah-admin`
(`src/lib/booking/` and `src/lib/booking/pricing/`) so the admin
manual-booking wizard prices and validates identically:

- `src/lib/services/booking/pricing/*` (this directory)
- `src/lib/types/person-type.ts`
- `src/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils.ts`
- `src/app/(public)/book/[orgSlug]/[tripSlug]/bookingValidation.ts`
- `src/lib/validations/booking.schema.ts`
- `src/lib/services/discount/*` (calculator, validators, orchestrator)

When you change any of them here, apply the same change in rihlaah-admin
(`src/lib/booking/README.md` lists the copies) in the same sprint.
