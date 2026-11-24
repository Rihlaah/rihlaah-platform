// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { trackMetaEvent } from '@/lib/analytics/meta';

afterEach(() => {
  delete window.fbq;
  vi.restoreAllMocks();
});

describe('trackMetaEvent', () => {
  it('is a no-op without window.fbq', () => {
    expect(() => trackMetaEvent('ViewContent', { value: 1 })).not.toThrow();
  });

  it('tracks with common params and a fresh eventID', () => {
    const fbq = vi.fn();
    window.fbq = fbq;
    document.title = 'Hadj';

    trackMetaEvent('AddToCart', { value: 10, currency: 'EUR' });
    trackMetaEvent('AddToCart', { value: 10, currency: 'EUR' });

    expect(fbq).toHaveBeenCalledWith(
      'track',
      'AddToCart',
      expect.objectContaining({
        value: 10,
        currency: 'EUR',
        page_title: 'Hadj',
        user_role: 'guest',
        post_type: 'product',
        plugin: 'Rihlaah',
        event_url: expect.stringContaining(window.location.host),
      }),
      { eventID: expect.any(String) },
    );
    const [first, second] = fbq.mock.calls.map((call) => call[3].eventID);
    expect(first).not.toBe(second);
  });
});
