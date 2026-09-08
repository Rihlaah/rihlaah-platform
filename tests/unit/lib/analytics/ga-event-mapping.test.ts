import { describe, expect, it } from 'vitest';

import { mapInternalEventToGa } from '@/lib/analytics/ga-event-mapping';

describe('mapInternalEventToGa', () => {
  it('maps view_page to a GA4 view_item event with trip items', () => {
    const result = mapInternalEventToGa('view_page', undefined, {
      tripSlug: 'hajj-2026',
      tripName: 'Hajj 2026',
    });

    expect(result).toEqual({
      name: 'view_item',
      params: {
        currency: 'EUR',
        items: [{ item_id: 'hajj-2026', item_name: 'Hajj 2026' }],
      },
    });
  });

  it('does not map view_page when trip slug/name are missing from context', () => {
    expect(mapInternalEventToGa('view_page', undefined, {})).toBeNull();
    expect(mapInternalEventToGa('view_page', undefined, { tripSlug: 'hajj-2026' })).toBeNull();
    expect(mapInternalEventToGa('view_page', undefined, { tripName: 'Hajj 2026' })).toBeNull();
  });

  it('does not map view_page when mirrorPageView is explicitly false', () => {
    // MobileBookingView sets this: DesktopBookingView's tree is always mounted
    // alongside it (CSS-only hidden/block split), so only one of the two
    // useBookingAnalytics instances should mirror view_page to GA per page load.
    const result = mapInternalEventToGa('view_page', undefined, {
      tripSlug: 'hajj-2026',
      tripName: 'Hajj 2026',
      mirrorPageView: false,
    });

    expect(result).toBeNull();
  });

  it('maps view_page when mirrorPageView is true or omitted', () => {
    const context = { tripSlug: 'hajj-2026', tripName: 'Hajj 2026' };
    const explicit = mapInternalEventToGa('view_page', undefined, {
      ...context,
      mirrorPageView: true,
    });
    const omitted = mapInternalEventToGa('view_page', undefined, context);

    expect(explicit).toEqual(omitted);
    expect(omitted).toEqual({
      name: 'view_item',
      params: { currency: 'EUR', items: [{ item_id: 'hajj-2026', item_name: 'Hajj 2026' }] },
    });
  });

  it('maps step_1_completed to begin_checkout with the booking total', () => {
    const result = mapInternalEventToGa(
      'step_1_completed',
      { totalTravelers: 2 },
      { tripSlug: 'hajj-2026', tripName: 'Hajj 2026', bookingTotal: 1999.5 },
    );

    expect(result).toEqual({
      name: 'begin_checkout',
      params: {
        currency: 'EUR',
        value: 1999.5,
        items: [{ item_id: 'hajj-2026', item_name: 'Hajj 2026' }],
      },
    });
  });

  it('does not map step_1_completed when the booking total is unknown', () => {
    const result = mapInternalEventToGa('step_1_completed', undefined, {
      tripSlug: 'hajj-2026',
      tripName: 'Hajj 2026',
    });

    expect(result).toBeNull();
  });

  it('maps interaction_payment_method to add_payment_info using the metadata method', () => {
    const result = mapInternalEventToGa(
      'interaction_payment_method',
      { method: 'ideal' },
      { bookingTotal: 500 },
    );

    expect(result).toEqual({
      name: 'add_payment_info',
      params: { currency: 'EUR', value: 500, payment_type: 'ideal' },
    });
  });

  it('does not map interaction_payment_method without a method or a booking total', () => {
    expect(
      mapInternalEventToGa('interaction_payment_method', {}, { bookingTotal: 500 }),
    ).toBeNull();
    expect(mapInternalEventToGa('interaction_payment_method', { method: 'ideal' }, {})).toBeNull();
  });

  it('maps purchase_attempt to the custom purchase_attempt GA event', () => {
    const result = mapInternalEventToGa('purchase_attempt', undefined, { bookingTotal: 500 });

    expect(result).toEqual({
      name: 'purchase_attempt',
      params: { currency: 'EUR', value: 500 },
    });
  });

  it('does not map purchase_attempt when the booking total is unknown', () => {
    expect(mapInternalEventToGa('purchase_attempt', undefined, {})).toBeNull();
  });

  it('returns null for internal events with no GA equivalent', () => {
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
      expect(
        mapInternalEventToGa(eventType, undefined, {
          tripSlug: 'hajj-2026',
          tripName: 'Hajj 2026',
          bookingTotal: 500,
        }),
      ).toBeNull();
    }
  });

  it('defaults context to an empty object', () => {
    expect(mapInternalEventToGa('view_page', undefined)).toBeNull();
  });
});
