import 'server-only';

import {
  findMinPricePerTrip,
  findOpenTripRows,
  type OpenTripRow,
} from '@/lib/repositories/sites/site-trip-repository';
import { isBookingPageOpen } from '@/lib/services/booking/booking-page-open';

import { nullableCentsOf } from './site-money';
import { toTripBasics } from './site-trip-summary';

import type { siteTripSummarySchema } from '@/lib/validations/sites-v1-response.schema';
import type { z } from 'zod';

// Card #756: GET /trips. Every open trip of the key's organization: both
// booking switches on and not departed (isBookingPageOpen, the booking page's
// own rule); a trip without a slug has no URL and is left out.

type SiteTripSummary = z.input<typeof siteTripSummarySchema>;

function isListable(row: OpenTripRow): row is OpenTripRow & { slug: string } {
  return Boolean(row.slug) && isBookingPageOpen(row.trip_booking_settings, row.start_date);
}

export async function listOpenTrips(organizationId: string): Promise<SiteTripSummary[]> {
  const rows = (await findOpenTripRows(organizationId)).filter(isListable);
  const minPrices = await findMinPricePerTrip(rows.map((row) => row.id));
  return rows.map((row) => ({
    ...toTripBasics(row, row.trip_booking_settings.is_sold_out),
    from_price_cents: nullableCentsOf(minPrices.get(row.id)),
  }));
}
