// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';

import { readCheckoutPage, rememberCheckoutPage } from '@/lib/analytics/checkout-page';

const fallback = { href: 'https://book.rihlaah.com/ch/trip', title: 'Trip | CH' };

beforeEach(() => sessionStorage.clear());

describe('checkout page attribution', () => {
  it('remembers the browser URL per booking, even after another checkout', () => {
    rememberCheckoutPage('booking-1', 'trip-1', {
      href: 'https://example.nl/product/one/?q=1',
      title: 'One',
    });
    rememberCheckoutPage('booking-2', 'trip-2', {
      href: 'https://example.nl/product/two/',
      title: 'Two',
    });
    expect(readCheckoutPage('booking-1', 'trip-1', fallback)).toEqual({
      href: 'https://example.nl/product/one/?q=1',
      title: 'One',
    });
  });

  it('falls back to the last checkout only for the same booking and trip', () => {
    rememberCheckoutPage('booking-1', 'trip-1', {
      href: 'https://example.nl/product/one/',
      title: 'One',
    });
    sessionStorage.removeItem('checkout-page-booking-1');
    expect(readCheckoutPage('booking-1', 'trip-1', fallback)).toEqual({
      href: 'https://example.nl/product/one/',
      title: 'One',
    });
    expect(readCheckoutPage('booking-1', 'trip-2', fallback)).toEqual(fallback);
    expect(readCheckoutPage('missing', 'trip-1', fallback)).toEqual(fallback);
  });

  it('ignores malformed or invalid stored data', () => {
    sessionStorage.setItem('checkout-page-booking-1', '{bad');
    expect(readCheckoutPage('booking-1', 'trip-1', fallback)).toEqual(fallback);
  });
});
