const MAX_PERCENTAGE = 100;

/**
 * Share of page views, capped at 100%. The numerator is already narrowed to
 * public-page bookings (see isPublicPageBooking), but a booking can still lack
 * a tracked view (analytics blocked, booking placed through the API, session
 * viewed before the window), and a share of views above 100% is meaningless.
 */
export function percentageOfViews(count: number, views: number): number {
  if (views <= 0) {
    return 0;
  }
  return Math.min((count / views) * MAX_PERCENTAGE, MAX_PERCENTAGE);
}

export interface BookingOrigin {
  created_by_admin_auth_user_id: string | null;
  payment_provider: string | null;
}

/**
 * Page views are only tracked on the public booking page, so only bookings made
 * there are comparable with them. Bookings an organizer made in the dashboard
 * (an admin user is recorded) and CSV imports (provider "imported") never had a view.
 */
export function isPublicPageBooking(booking: BookingOrigin): boolean {
  return !booking.created_by_admin_auth_user_id && booking.payment_provider !== 'imported';
}
