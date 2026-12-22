// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GA4_ECOMMERCE_EVENTS, trackGaEvent } from '@/lib/analytics/ga';

const COMMON = vi.hoisted(() => ({
  page_title: 'Hadj',
  event_url: 'host/path',
  user_role: 'guest',
  post_type: 'product',
  plugin: 'Rihlaah',
}));

vi.mock('@/lib/analytics/common-event-params', () => ({
  readCommonEventParams: () => COMMON,
}));

const VIEW_ITEM_PARAMS = {
  currency: 'EUR',
  items: [{ item_id: 'hajj-2026', item_name: 'Hajj 2026' }],
};

afterEach(() => {
  delete window.gtag;
  delete window.dataLayer;
  delete window.__orgAnalyticsTransport;
});

describe('trackGaEvent in gtag mode', () => {
  it('lets checkout page fields override the current success page for purchase', () => {
    const gtag = vi.fn();
    window.gtag = gtag;
    const page = {
      page_location: 'https://example.nl/product/a/',
      page_path: '/product/a/',
      page_title: 'Checkout',
      event_url: 'example.nl/product/a/',
    };
    trackGaEvent('purchase', { ...VIEW_ITEM_PARAMS, ...page });
    expect(gtag).toHaveBeenCalledWith('event', 'purchase', {
      ...COMMON,
      ...VIEW_ITEM_PARAMS,
      ...page,
    });
  });
  it('forwards the event to gtag unchanged', () => {
    const gtag = vi.fn();
    window.gtag = gtag;

    trackGaEvent('view_item', VIEW_ITEM_PARAMS);

    expect(gtag).toHaveBeenCalledWith('event', 'view_item', {
      ...COMMON,
      ...VIEW_ITEM_PARAMS,
    });
    expect(window.dataLayer).toBeUndefined();
  });
});

describe('trackGaEvent in GTM mode', () => {
  it('puts overridden page fields beside ecommerce for purchase', () => {
    window.__orgAnalyticsTransport = 'gtm';
    const page = {
      page_location: 'https://example.nl/product/a/',
      page_path: '/product/a/',
      page_title: 'Checkout',
      event_url: 'example.nl/product/a/',
    };
    trackGaEvent('purchase', { ...VIEW_ITEM_PARAMS, ...page });
    expect(window.dataLayer).toEqual([
      { ecommerce: null },
      { event: 'purchase', ecommerce: VIEW_ITEM_PARAMS, ...COMMON, ...page },
    ]);
  });
  it.each([...GA4_ECOMMERCE_EVENTS])(
    'clears the previous ecommerce object, then pushes %s under ecommerce',
    (eventName) => {
      window.__orgAnalyticsTransport = 'gtm';

      trackGaEvent(eventName, VIEW_ITEM_PARAMS);

      expect(window.dataLayer).toEqual([
        { ecommerce: null },
        { event: eventName, ecommerce: VIEW_ITEM_PARAMS, ...COMMON },
      ]);
    },
  );

  it('covers exactly the GA4 ecommerce events the funnel fires', () => {
    expect([...GA4_ECOMMERCE_EVENTS].sort()).toEqual(
      ['add_payment_info', 'add_to_cart', 'begin_checkout', 'purchase', 'view_item'].sort(),
    );
  });

  it('pushes non-ecommerce events with their params flattened', () => {
    window.__orgAnalyticsTransport = 'gtm';

    trackGaEvent('purchase_attempt', { currency: 'EUR', value: 1250 });

    expect(window.dataLayer).toEqual([
      { event: 'purchase_attempt', ...COMMON, currency: 'EUR', value: 1250 },
    ]);
  });

  it('appends to a dataLayer the GTM bootstrap already created', () => {
    window.__orgAnalyticsTransport = 'gtm';
    window.dataLayer = [{ event: 'gtm.js' }];

    trackGaEvent('purchase_attempt');

    expect(window.dataLayer).toEqual([
      { event: 'gtm.js' },
      { event: 'purchase_attempt', ...COMMON },
    ]);
  });

  it('prefers the dataLayer over gtag when both are present', () => {
    window.__orgAnalyticsTransport = 'gtm';
    const gtag = vi.fn();
    window.gtag = gtag;

    trackGaEvent('purchase_attempt', { value: 1 });

    expect(gtag).not.toHaveBeenCalled();
    expect(window.dataLayer).toEqual([{ event: 'purchase_attempt', ...COMMON, value: 1 }]);
  });
});

describe('trackGaEvent without a loaded transport', () => {
  it('is a silent no-op', () => {
    expect(() => trackGaEvent('view_item', VIEW_ITEM_PARAMS)).not.toThrow();
    expect(window.dataLayer).toBeUndefined();
  });
});
