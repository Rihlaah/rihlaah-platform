import { describe, expect, it } from 'vitest';

import { mapInternalEventToMeta } from '@/lib/analytics/meta-event-mapping';

const CONTEXT = {
  tripSlug: 'hajj-2026',
  tripName: 'Hajj 2026',
  tripStartDate: '2026-12-10',
  fromPrice: 1999,
  bookingTotal: 4200,
};

describe('mapInternalEventToMeta', () => {
  it('maps view_page to ViewContent with the from price', () => {
    expect(mapInternalEventToMeta('view_page', CONTEXT)).toEqual([
      {
        name: 'ViewContent',
        params: {
          content_ids: ['hajj-2026'],
          content_type: 'product',
          content_name: 'Hajj 2026',
          category_name: 'December',
          value: 1999,
          currency: 'EUR',
          contents: [{ id: 'hajj-2026', quantity: 1 }],
          product_price: 1999,
        },
      },
    ]);
  });

  it('does not map view_page for the mirrorPageView:false instance or without a trip', () => {
    expect(mapInternalEventToMeta('view_page', { ...CONTEXT, mirrorPageView: false })).toEqual([]);
    expect(mapInternalEventToMeta('view_page', {})).toEqual([]);
  });

  it('maps step_1_completed to AddToCart then InitiateCheckout', () => {
    const events = mapInternalEventToMeta('step_1_completed', CONTEXT);

    expect(events.map((event) => event.name)).toEqual(['AddToCart', 'InitiateCheckout']);
    expect(events[0].params).toMatchObject({
      value: 4200,
      currency: 'EUR',
      contents: [{ id: 'hajj-2026', quantity: 1, item_price: 4200 }],
    });
    expect(events[1].params).toEqual({ ...events[0].params, num_items: 1 });
  });

  it('does not map step_1_completed without a booking total', () => {
    expect(
      mapInternalEventToMeta('step_1_completed', { ...CONTEXT, bookingTotal: undefined }),
    ).toEqual([]);
  });

  it.each(['interaction_payment_method', 'purchase_attempt', 'purchase_completed'] as const)(
    'sends nothing to Meta for %s',
    (eventType) => {
      expect(mapInternalEventToMeta(eventType, CONTEXT)).toEqual([]);
    },
  );
});
