export interface CheckoutPage {
  href: string;
  title: string;
}

interface StoredCheckoutPage extends CheckoutPage {
  tripId: string;
  bookingId: string;
}

const LAST_CHECKOUT_KEY = 'checkout-page-last';

export function rememberCheckoutPage(bookingId: string, tripId: string, page: CheckoutPage): void {
  try {
    const value = JSON.stringify({ ...page, tripId, bookingId });
    sessionStorage.setItem(`checkout-page-${bookingId}`, value);
    sessionStorage.setItem(LAST_CHECKOUT_KEY, value);
  } catch {
    // Analytics must never prevent a booking when storage is unavailable.
  }
}

function storedPage(key: string, tripId: string, bookingId: string): CheckoutPage | undefined {
  try {
    const stored = JSON.parse(sessionStorage.getItem(key) ?? 'null') as StoredCheckoutPage | null;
    if (
      !stored ||
      stored.tripId !== tripId ||
      stored.bookingId !== bookingId ||
      typeof stored.title !== 'string'
    ) {
      return undefined;
    }
    const url = new URL(stored.href);
    if (!['http:', 'https:'].includes(url.protocol)) {
      return undefined;
    }
    return { href: url.href, title: stored.title };
  } catch {
    return undefined;
  }
}

export function readCheckoutPage(
  bookingId: string,
  tripId: string,
  fallback: CheckoutPage,
): CheckoutPage {
  return (
    storedPage(`checkout-page-${bookingId}`, tripId, bookingId) ??
    storedPage(LAST_CHECKOUT_KEY, tripId, bookingId) ??
    fallback
  );
}

export function checkoutPageParams(page: CheckoutPage) {
  const url = new URL(page.href);
  return {
    page_location: page.href,
    page_path: url.pathname,
    page_title: page.title,
    event_url: url.host + url.pathname,
  };
}
