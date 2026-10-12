import { expect, test } from '@playwright/test';

// Public booking page happy path (card #47 milestone 2, BOOK section).
//
// The route is tenant-scoped: /book/[orgSlug]/[tripSlug] (see
// src/app/(public)/book/[orgSlug]/[tripSlug]/page.tsx), backed by
// POST /api/booking/create and POST /api/booking/[bookingId]/checkout. There
// is no fixture-seeding pattern for this suite yet — tests/e2e runs in the
// ci-develop.yml `e2e` job with only SUPABASE_URL/ANON_KEY/SITE_URL (no
// SUPABASE_SERVICE_ROLE_KEY), unlike tests/security's live-provisioning
// pattern (tests/security/admin-platform-refusal.spec.ts), so this spec cannot
// self-provision an org/trip/room_type_count the way that suite does.
//
// Skeleton for now: gated on two env vars that must point at an existing,
// bookable trip on the target Supabase project. Wire
// E2E_BOOKING_ORG_SLUG / E2E_BOOKING_TRIP_SLUG into ci-develop.yml's `e2e`
// job (plus a seed migration/script for a durable fixture trip) as a
// follow-up; until then this spec skips cleanly in every CI run.

const ORG_SLUG = process.env.E2E_BOOKING_ORG_SLUG;
const TRIP_SLUG = process.env.E2E_BOOKING_TRIP_SLUG;
const BOOKING_FIXTURE_CONFIGURED = Boolean(ORG_SLUG && TRIP_SLUG);

test.describe('Public booking flow (TC-BOOK happy path)', () => {
  test.skip(
    !BOOKING_FIXTURE_CONFIGURED,
    'Needs a pre-seeded bookable trip: set E2E_BOOKING_ORG_SLUG + E2E_BOOKING_TRIP_SLUG ' +
      'to an org/trip slug pair with at least one bookable room_type_count on the target ' +
      'Supabase project. Not yet wired into ci-develop.yml — see the comment above.',
  );

  test('loads the booking page for the fixture trip without console errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto(`/book/${ORG_SLUG}/${TRIP_SLUG}`);
    await page.waitForLoadState('networkidle');

    expect(consoleErrors).toEqual([]);
  });

  test('completes a full booking and reaches Stripe checkout', async ({ page }) => {
    await page.goto(`/book/${ORG_SLUG}/${TRIP_SLUG}`);

    // TODO once the fixture is wired: select a room in RoomSelectionSection,
    // fill PersonsSection + BookingFormSection (see
    // bookingValidation.ts's REQUIRED_FIELD_RULES for the field set covered
    // by TC-BOOK-002), accept the terms checkbox, submit via TabNavigation
    // (POST /api/booking/create), then assert the browser is redirected to a
    // checkout.stripe.com URL (POST /api/booking/[bookingId]/checkout).
    test.fixme(true, 'Flesh out once E2E_BOOKING_ORG_SLUG / E2E_BOOKING_TRIP_SLUG are wired up.');
  });
});
