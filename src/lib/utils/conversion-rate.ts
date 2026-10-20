/** Share of page views, capped at 100 (bookings can exist without a tracked view). */
export function percentageOfViews(count: number, views: number): number {
  if (views <= 0) {
    return 0;
  }
  return Math.min((count / views) * 100, 100);
}
