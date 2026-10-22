/** Share of page views. Not capped: the numerator is chosen to match the views, see isPublicPageBooking. */
export function percentageOfViews(count: number, views: number): number {
  if (views <= 0) {
    return 0;
  }
  return (count / views) * 100;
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
