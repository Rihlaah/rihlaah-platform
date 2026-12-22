import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const trackEvent = vi.fn(async () => undefined);
const trackGaEvent = vi.fn();
const trackMetaEvent = vi.fn();
const analytics = { sessionId: 'sess-1' as string | null };

vi.mock('@/hooks/useBookingAnalytics', () => ({
  useBookingAnalytics: () => ({ trackEvent, sessionId: analytics.sessionId }),
}));
vi.mock('@/lib/analytics/ga', () => ({ trackGaEvent }));
vi.mock('@/lib/analytics/meta', () => ({ trackMetaEvent }));

const { default: BookingSuccessTracker } =
  await import('@/app/(public)/booking/success/BookingSuccessTracker');

const PROPS = {
  tripId: 'trip-1',
  bookingId: 'bk-1',
  bookingNumber: 'RH-1001',
  totalAmount: 1000,
  tripSlug: 'umrah',
  tripName: 'Umrah',
  tripStartDate: '2026-12-10',
  paymentMethod: 'full' as string | null,
  depositAmount: 300 as number | null,
  checkoutUrl: 'https://book.rihlaah.com/ch/umrah',
  checkoutTitle: 'Umrah | CH',
};

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  analytics.sessionId = 'sess-1';
});

describe('BookingSuccessTracker (card #480)', () => {
  it('sends purchase_completed once with the booking number and total', () => {
    const { rerender } = render(<BookingSuccessTracker {...PROPS} />);
    rerender(<BookingSuccessTracker {...PROPS} />);

    expect(trackEvent).toHaveBeenCalledTimes(1);
    expect(trackEvent).toHaveBeenCalledWith(
      'purchase_completed',
      expect.objectContaining({ transaction_id: 'RH-1001', value: 1000 }),
    );
  });

  it('sends the GA4 purchase and the Meta Purchase once with the PixelYourSite shape', () => {
    const { rerender } = render(<BookingSuccessTracker {...PROPS} />);
    rerender(<BookingSuccessTracker {...PROPS} />);

    expect(trackGaEvent).toHaveBeenCalledTimes(1);
    expect(trackGaEvent).toHaveBeenCalledWith('purchase', {
      event_category: 'ecommerce',
      transaction_id: 'RH-1001',
      currency: 'EUR',
      value: 1000,
      page_location: 'https://book.rihlaah.com/ch/umrah',
      page_path: '/ch/umrah',
      page_title: 'Umrah | CH',
      event_url: 'book.rihlaah.com/ch/umrah',
      items: [
        {
          item_id: 'umrah',
          item_name: 'Umrah',
          quantity: 1,
          price: 1000,
          item_category: 'December',
        },
      ],
    });
    expect(trackMetaEvent).toHaveBeenCalledTimes(1);
    expect(trackMetaEvent).toHaveBeenCalledWith('Purchase', {
      content_type: 'product',
      content_ids: ['umrah'],
      content_name: 'Umrah',
      category_name: 'December',
      contents: [{ id: 'umrah', quantity: 1, item_price: 1000 }],
      num_items: 1,
      value: 1000,
      currency: 'EUR',
      order_id: 'RH-1001',
      page_title: 'Umrah | CH',
      event_url: 'book.rihlaah.com/ch/umrah',
    });
  });

  it('reports the order total as the value of a deposit booking', () => {
    render(<BookingSuccessTracker {...PROPS} paymentMethod="deposit" />);

    expect(trackGaEvent).toHaveBeenCalledWith(
      'purchase',
      expect.objectContaining({ value: 1000, items: [expect.objectContaining({ price: 1000 })] }),
    );
    expect(trackMetaEvent).toHaveBeenCalledWith(
      'Purchase',
      expect.objectContaining({
        value: 1000,
        contents: [expect.objectContaining({ item_price: 1000 })],
      }),
    );
  });

  it('uses the stored checkout page and labelled categories', () => {
    sessionStorage.setItem(
      'checkout-page-bk-1',
      JSON.stringify({
        tripId: 'trip-1',
        bookingId: 'bk-1',
        href: 'https://celebrityhajj.nl/product/demo/?from=home',
        title: 'Demo checkout',
      }),
    );
    render(
      <BookingSuccessTracker
        {...PROPS}
        tripTexts={[
          { label: 'GA4 categorie', value: 'Ramadan' },
          { label: 'Pakket', value: 'Budget' },
        ]}
      />,
    );
    expect(trackGaEvent).toHaveBeenCalledWith(
      'purchase',
      expect.objectContaining({
        page_location: 'https://celebrityhajj.nl/product/demo/?from=home',
        page_path: '/product/demo/',
        page_title: 'Demo checkout',
        event_url: 'celebrityhajj.nl/product/demo/',
        items: [expect.objectContaining({ item_category: 'Ramadan', item_category2: 'Budget' })],
      }),
    );
    expect(trackMetaEvent).toHaveBeenCalledWith(
      'Purchase',
      expect.objectContaining({
        category_name: 'Ramadan',
        page_title: 'Demo checkout',
        event_url: 'celebrityhajj.nl/product/demo/',
      }),
    );
  });

  it('falls back to the trip id when the trip has no slug', () => {
    render(<BookingSuccessTracker {...PROPS} tripSlug={null} />);

    expect(trackMetaEvent).toHaveBeenCalledWith(
      'Purchase',
      expect.objectContaining({ content_ids: ['trip-1'] }),
    );
  });

  it('waits for the analytics session before sending', () => {
    analytics.sessionId = null;
    render(<BookingSuccessTracker {...PROPS} />);

    expect(trackEvent).not.toHaveBeenCalled();
  });

  it('does not send again in the same browser session', () => {
    render(<BookingSuccessTracker {...PROPS} />);
    render(<BookingSuccessTracker {...PROPS} />);

    expect(trackEvent).toHaveBeenCalledTimes(1);
    expect(trackMetaEvent).toHaveBeenCalledTimes(1);
  });
});
