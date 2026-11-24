import { describe, expect, it } from 'vitest';

import {
  buildGaCartEvent,
  buildGaPurchase,
  buildGaViewItem,
  buildMetaAddToCart,
  buildMetaInitiateCheckout,
  buildMetaPurchase,
  buildMetaViewContent,
} from '@/lib/analytics/booking-event-payloads';

const TRIP = { id: 'hadj-2026', name: 'Hadj 2026', category: 'December' };
const ITEM = { item_id: 'hadj-2026', item_name: 'Hadj 2026', item_category: 'December' };
const META_CONTENT = {
  content_ids: ['hadj-2026'],
  content_type: 'product',
  content_name: 'Hadj 2026',
  category_name: 'December',
};

describe('GA4 payload builders', () => {
  it('builds view_item with the from price', () => {
    expect(buildGaViewItem(TRIP, 1999)).toEqual({
      event_category: 'ecommerce',
      currency: 'EUR',
      value: 1999,
      items: [{ ...ITEM, quantity: 1, price: 1999 }],
    });
  });

  it('builds the cart events with the booking total', () => {
    expect(buildGaCartEvent(TRIP, 4200)).toEqual({
      event_category: 'ecommerce',
      currency: 'EUR',
      value: 4200,
      items: [{ ...ITEM, quantity: 1, price: 4200 }],
    });
  });

  it('builds purchase with the transaction id and the amount paid now', () => {
    expect(buildGaPurchase(TRIP, { orderId: 'BK-1', amount: 300 })).toEqual({
      event_category: 'ecommerce',
      transaction_id: 'BK-1',
      currency: 'EUR',
      value: 300,
      items: [{ ...ITEM, quantity: 1, price: 300 }],
    });
  });
});

describe('Meta payload builders', () => {
  it('builds ViewContent', () => {
    expect(buildMetaViewContent(TRIP, 1999)).toEqual({
      ...META_CONTENT,
      value: 1999,
      currency: 'EUR',
      contents: [{ id: 'hadj-2026', quantity: 1 }],
      product_price: 1999,
    });
  });

  it('builds AddToCart', () => {
    expect(buildMetaAddToCart(TRIP, 4200)).toEqual({
      ...META_CONTENT,
      value: 4200,
      currency: 'EUR',
      contents: [{ id: 'hadj-2026', quantity: 1, item_price: 4200 }],
    });
  });

  it('builds InitiateCheckout as AddToCart plus num_items', () => {
    expect(buildMetaInitiateCheckout(TRIP, 4200)).toEqual({
      ...buildMetaAddToCart(TRIP, 4200),
      num_items: 1,
    });
  });

  it('builds Purchase with order_id and the amount paid now', () => {
    expect(buildMetaPurchase(TRIP, { orderId: 'BK-1', amount: 300 })).toEqual({
      ...META_CONTENT,
      contents: [{ id: 'hadj-2026', quantity: 1, item_price: 300 }],
      num_items: 1,
      value: 300,
      currency: 'EUR',
      order_id: 'BK-1',
    });
  });
});
