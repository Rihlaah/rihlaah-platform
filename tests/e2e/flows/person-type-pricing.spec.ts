import { expect, type Locator, type Page, test } from '@playwright/test';

// Card #240 worked example (docs/tickets/CARD_240_PERSON_TYPE_PRICING_PLAN.md
// §8) — drives the public booking page's persons + rooms steppers and
// asserts the summary totals the plan specifies for the configured person
// types / room capacities below.
//
// Like tests/e2e/flows/booking-flow.spec.ts, this needs a pre-seeded,
// bookable trip and is not yet wired into ci-develop.yml — it skips cleanly
// everywhere until E2E_BOOKING_ORG_SLUG, E2E_BOOKING_TRIP_SLUG and
// E2E_PERSON_TYPE_FIXTURE=1 are all set.
//
// The fixture trip (org slug E2E_BOOKING_ORG_SLUG, trip slug
// E2E_BOOKING_TRIP_SLUG) must carry the exact person-type/room-capacity
// config the plan's §8 worked example uses. Applied directly against the
// local Supabase Postgres (never against a hosted project — see
// .claude/rules/migrations.md), it looks like this:
//
//   -- Room capacity + price per person, for every accommodation on the trip
//   -- (room_type_counts.places is the D3/D4 capacity column from the plan):
//   UPDATE room_type_counts
//      SET price_per_person = 2675, places = 1
//    WHERE room_type = '1-persoons'
//      AND accommodation_id IN (
//            SELECT id FROM trip_accommodations WHERE trip_id = :trip_id
//          );
//   UPDATE room_type_counts
//      SET price_per_person = 1925, places = 2
//    WHERE room_type = '2-persoons'
//      AND accommodation_id IN (
//            SELECT id FROM trip_accommodations WHERE trip_id = :trip_id
//          );
//
//   -- Person types (trip_booking_settings.persons_config_override — the
//   -- D1/D2 price_rule + room_places shape from the plan):
//   UPDATE trip_booking_settings
//      SET persons_config_override = '[
//        {"name":"Volwassen","active":true,"sortOrder":1,
//         "price_rule":{"kind":"none"},"description":"Vanaf 12 jaar",
//         "room_places":1,"label_singular":"Volwassene"},
//        {"name":"Kind met bed","active":true,"sortOrder":2,
//         "price_rule":{"kind":"discount","amount":125},
//         "description":"7 t/m 11 jaar","room_places":1,
//         "label_singular":"Kind met bed"},
//        {"name":"Kinderen zonder bed","active":true,"sortOrder":3,
//         "price_rule":{"kind":"fixed","amount":1375},
//         "description":"2 t/m 6 jaar","room_places":0,
//         "label_singular":"Kind zonder bed"},
//        {"name":"Baby","active":true,"sortOrder":4,
//         "price_rule":{"kind":"fixed","amount":350},
//         "description":"0 t/m 1 jaar","room_places":0,
//         "label_singular":"Baby"}
//      ]'::jsonb
//    WHERE trip_id = :trip_id;
//
// With 2 Volwassen + 1 Kind met bed + 1 Kinderen zonder bed + 1 Baby, and
// rooms 2×2-persoons + 1×1-persoons (3 booked places for 3 room-taking
// travelers), the plan's §8 table expects:
//   rooms_amount 6525.00, persons_amount 1725.00 (1375 + 350),
//   persons_discount_amount 125.00, total_amount 8125.00 — i.e. on the
//   booking page: Subtotaal € 8.250,00, Korting − € 125,00, Totaal € 8.125,00.

const ORG_SLUG = process.env.E2E_BOOKING_ORG_SLUG;
const TRIP_SLUG = process.env.E2E_BOOKING_TRIP_SLUG;
const FIXTURE_APPLIED = process.env.E2E_PERSON_TYPE_FIXTURE === '1';
const FIXTURE_CONFIGURED = Boolean(ORG_SLUG && TRIP_SLUG && FIXTURE_APPLIED);

// PersonsSection.tsx / RoomSelectionSection.tsx render both a desktop and a
// mobile variant of every row (toggled by CSS breakpoint, both mounted at
// once), so a plain exact-text match resolves to two elements. Intersecting
// with `:visible` narrows that down to the one the current viewport shows.
function visibleExact(page: Page, text: string): Locator {
  return page.getByText(text, { exact: true }).and(page.locator(':visible'));
}

// Persons and rooms rows share one shape: a leaf node with the item's exact
// name, two levels below a row that also holds a counter with an increment
// button (first) and a decrement button (second) — see PersonRow /
// PersonCounter in PersonsSection.tsx and RoomCard / RoomCardCounter in
// RoomSelectionSection.tsx. Neither carries a test id or aria-label on
// desktop, so the row is located by that name instead.
async function incrementCounter(page: Page, name: string, times: number): Promise<void> {
  const row = visibleExact(page, name).first().locator('xpath=../..');
  const incrementButton = row.locator('button').first();
  for (let click = 0; click < times; click += 1) {
    await incrementButton.click();
  }
}

test.describe('Person-type pricing (card #240 worked example)', () => {
  test.skip(
    !FIXTURE_CONFIGURED,
    'Needs a pre-seeded trip with the card #240 person-type/room fixture: set ' +
      'E2E_BOOKING_ORG_SLUG + E2E_BOOKING_TRIP_SLUG to that trip and E2E_PERSON_TYPE_FIXTURE=1 ' +
      'to confirm the fixture SQL above has been applied. See the header comment for the SQL.',
  );

  test('persons + rooms selection totals Subtotaal/Korting/Totaal per plan §8', async ({
    page,
  }) => {
    await page.goto(`/book/${ORG_SLUG}/${TRIP_SLUG}`);

    await incrementCounter(page, 'Volwassen', 2);
    await incrementCounter(page, 'Kind met bed', 1);
    await incrementCounter(page, 'Kinderen zonder bed', 1);
    await incrementCounter(page, 'Baby', 1);

    await incrementCounter(page, '2-persoons', 2);
    await incrementCounter(page, '1-persoons', 1);

    await expect(visibleExact(page, '€ 8.250,00').first()).toBeVisible();
    await expect(visibleExact(page, '- € 125,00').first()).toBeVisible();
    await expect(visibleExact(page, '€ 8.125,00').first()).toBeVisible();
  });
});
