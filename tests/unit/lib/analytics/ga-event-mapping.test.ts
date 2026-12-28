import { describe, expect, it } from 'vitest';

import { mapInternalEventToGa } from '@/lib/analytics/ga-event-mapping';

const CONTEXT = {
  tripSlug: 'hajj-2026',
  tripName: 'Hajj 2026',
  tripStartDate: '2026-12-10',
  fromPrice: 1999,
  bookingTotal: 4200,
};
const ITEM = { item_id: 'hajj-2026', item_name: 'Hajj 2026', item_category: 'December' };

describe('mapInternalEventToGa', () => {
  it('uses labelled categories for view and cart events', () => {
    const context = {
      ...CONTEXT,
      tripTexts: [
        { label: 'Maand', value: 'Ramadan' },
        { label: 'Pakket', value: 'Budget' },
      ],
    };
    const events = [
      ...mapInternalEventToGa('view_page', undefined, context),
      ...mapInternalEventToGa('step_1_completed', undefined, context),
    ];
    expect(events.map((event) => event.name)).toEqual([
      'view_item',
      'add_to_cart',
      'begin_checkout',
    ]);
    for (const event of events) {
      expect(event.params.items).toEqual([
        expect.objectContaining({ item_category: 'Ramadan', item_category2: 'Budget' }),
      ]);
    }
  });
  it('maps view_page to view_item with the from price and the month category', () => {
    expect(mapInternalEventToGa('view_page', undefined, CONTEXT)).toEqual([
      {
        name: 'view_item',
        params: {
          event_category: 'ecommerce',
          currency: 'EUR',
          value: 1999,
          items: [{ ...ITEM, quantity: 1, price: 1999 }],
        },
      },
    ]);
  });

  it('does not map view_page when trip slug/name are missing from context', () => {
    expect(mapInternalEventToGa('view_page', undefined, {})).toEqual([]);
    expect(mapInternalEventToGa('view_page', undefined, { tripSlug: 'hajj-2026' })).toEqual([]);
    expect(mapInternalEventToGa('view_page', undefined, { tripName: 'Hajj 2026' })).toEqual([]);
  });

  it('does not map view_page when mirrorPageView is explicitly false', () => {
    // MobileBookingView sets this: DesktopBookingView's tree is always mounted
    // alongside it (CSS-only hidden/block split), so only one of the two
    // useBookingAnalytics instances should mirror view_page to GA per page load.
    expect(
      mapInternalEventToGa('view_page', undefined, { ...CONTEXT, mirrorPageView: false }),
    ).toEqual([]);
  });

  it('maps view_page when mirrorPageView is true or omitted', () => {
    const explicit = mapInternalEventToGa('view_page', undefined, {
      ...CONTEXT,
      mirrorPageView: true,
    });
    expect(explicit).toEqual(mapInternalEventToGa('view_page', undefined, CONTEXT));
    expect(explicit).toHaveLength(1);
  });

  it('omits item_category when the trip start date is unknown', () => {
    const [event] = mapInternalEventToGa('view_page', undefined, {
      ...CONTEXT,
      tripStartDate: null,
    });
    const items = event.params.items as Array<Record<string, unknown>>;
    expect(items[0].item_category).toBeUndefined();
  });

  it('maps step_1_completed to add_to_cart then begin_checkout with the booking total', () => {
    const params = {
      event_category: 'ecommerce',
      currency: 'EUR',
      value: 4200,
      items: [{ ...ITEM, quantity: 1, price: 4200 }],
    };

    expect(mapInternalEventToGa('step_1_completed', { totalTravelers: 2 }, CONTEXT)).toEqual([
      { name: 'add_to_cart', params },
      { name: 'begin_checkout', params },
    ]);
  });

  it('does not map step_1_completed when the booking total is unknown', () => {
    expect(
      mapInternalEventToGa('step_1_completed', undefined, { ...CONTEXT, bookingTotal: undefined }),
    ).toEqual([]);
  });

  it('maps interaction_payment_method to add_payment_info using the metadata method', () => {
    expect(
      mapInternalEventToGa(
        'interaction_payment_method',
        { method: 'ideal' },
        { bookingTotal: 500 },
      ),
    ).toEqual([
      {
        name: 'add_payment_info',
        params: { currency: 'EUR', value: 500, payment_type: 'ideal' },
      },
    ]);
  });

  it('does not map interaction_payment_method without a method or a booking total', () => {
    expect(mapInternalEventToGa('interaction_payment_method', {}, { bookingTotal: 500 })).toEqual(
      [],
    );
    expect(mapInternalEventToGa('interaction_payment_method', { method: 'ideal' }, {})).toEqual([]);
  });

  it('maps purchase_attempt to the custom purchase_attempt GA event', () => {
    expect(mapInternalEventToGa('purchase_attempt', undefined, { bookingTotal: 500 })).toEqual([
      { name: 'purchase_attempt', params: { currency: 'EUR', value: 500 } },
    ]);
  });

  it('does not map purchase_attempt when the booking total is unknown', () => {
    expect(mapInternalEventToGa('purchase_attempt', undefined, {})).toEqual([]);
  });

  it('returns nothing for internal events with no GA equivalent', () => {
    const unmapped = [
      'interaction_start',
      'interaction_persons',
      'interaction_rooms',
      'interaction_extras',
      'interaction_payment_schedule',
      'interaction_details_form',
      'step2_details',
      'purchase_completed',
      'drop_off',
    ] as const;

    for (const eventType of unmapped) {
      expect(mapInternalEventToGa(eventType, undefined, CONTEXT)).toEqual([]);
    }
  });

  it('defaults context to an empty object', () => {
    expect(mapInternalEventToGa('view_page', undefined)).toEqual([]);
  });
});
