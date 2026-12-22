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

const FROM_PRICE = 1999;
const TOTAL = 4200;
const DEPOSIT = 300;
const TRIP = { id: 'hadj-2026', name: 'Hadj 2026', category: 'December' };
const ITEM = { item_id: 'hadj-2026', item_name: 'Hadj 2026', item_category: 'December' };
const META_CONTENT = {
  content_ids: ['hadj-2026'],
  content_type: 'product',
  content_name: 'Hadj 2026',
  category_name: 'December',
};

describe('GA4 payload builders', () => {
  it('includes the optional second category on every item', () => {
    const trip = { ...TRIP, category2: 'Budget' };
    for (const payload of [
      buildGaViewItem(trip, FROM_PRICE),
      buildGaCartEvent(trip, TOTAL),
      buildGaPurchase(trip, { orderId: 'BK-1', amount: TOTAL }),
    ]) {
      expect(payload.items[0]).toMatchObject({
        item_category: 'December',
        item_category2: 'Budget',
      });
    }
    expect(buildGaViewItem(TRIP, FROM_PRICE).items[0]).not.toHaveProperty('item_category2');
  });
  it('builds view_item with the from price', () => {
    expect(buildGaViewItem(TRIP, FROM_PRICE)).toEqual({
      event_category: 'ecommerce',
      currency: 'EUR',
      value: FROM_PRICE,
      items: [{ ...ITEM, quantity: 1, price: FROM_PRICE }],
    });
  });

  it('builds the cart events with the booking total', () => {
    expect(buildGaCartEvent(TRIP, TOTAL)).toEqual({
      event_category: 'ecommerce',
      currency: 'EUR',
      value: TOTAL,
      items: [{ ...ITEM, quantity: 1, price: TOTAL }],
    });
  });

  it('builds purchase with the transaction id and the amount paid now', () => {
    expect(buildGaPurchase(TRIP, { orderId: 'BK-1', amount: DEPOSIT })).toEqual({
      event_category: 'ecommerce',
      transaction_id: 'BK-1',
      currency: 'EUR',
      value: DEPOSIT,
      items: [{ ...ITEM, quantity: 1, price: DEPOSIT }],
    });
  });
});

describe('Meta payload builders', () => {
  it('builds ViewContent', () => {
    expect(buildMetaViewContent(TRIP, FROM_PRICE)).toEqual({
      ...META_CONTENT,
      value: FROM_PRICE,
      currency: 'EUR',
      contents: [{ id: 'hadj-2026', quantity: 1 }],
      product_price: FROM_PRICE,
    });
  });

  it('builds AddToCart', () => {
    expect(buildMetaAddToCart(TRIP, TOTAL)).toEqual({
      ...META_CONTENT,
      value: TOTAL,
      currency: 'EUR',
      contents: [{ id: 'hadj-2026', quantity: 1, item_price: TOTAL }],
    });
  });

  it('builds InitiateCheckout as AddToCart plus num_items', () => {
    expect(buildMetaInitiateCheckout(TRIP, TOTAL)).toEqual({
      ...buildMetaAddToCart(TRIP, TOTAL),
      num_items: 1,
    });
  });

  it('builds Purchase with order_id and the amount paid now', () => {
    expect(buildMetaPurchase(TRIP, { orderId: 'BK-1', amount: DEPOSIT })).toEqual({
      ...META_CONTENT,
      contents: [{ id: 'hadj-2026', quantity: 1, item_price: DEPOSIT }],
      num_items: 1,
      value: DEPOSIT,
      currency: 'EUR',
      order_id: 'BK-1',
    });
  });
});
