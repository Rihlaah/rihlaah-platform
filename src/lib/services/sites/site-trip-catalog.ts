import 'server-only';

import { findFlightsPerTrip } from '@/lib/repositories/sites/site-itinerary-repository';
import {
  findMinPricePerTrip,
  findOpenTripRows,
  findOrganizationBookingSettings,
  type OpenTripRow,
} from '@/lib/repositories/sites/site-trip-repository';
import { resolveTripOrOrgValue } from '@/lib/services/booking/booking-page-config';
import { isBookingPageOpen } from '@/lib/services/booking/booking-page-open';

import { toFlightsSummary } from './site-flight-summary';
import { nullableCentsOf } from './site-money';
import {
  toSiteCovers,
  toSiteGalleryImageUrls,
  toSitePromotion,
  toSiteTexts,
  toSiteVideoUrl,
} from './site-trip-content-mappers';
import { toTripBasics } from './site-trip-summary';

import type { ModalConfig, OrgSettings } from '@/lib/services/booking/booking-page-config';
import type { siteTripListResponseSchema } from '@/lib/validations/sites-v1-response.schema';
import type { z } from 'zod';

// Card #756: GET /trips. Every open trip of the key's organization: both
// booking switches on and not departed (isBookingPageOpen, the booking page's
// own rule); a trip without a slug has no URL and is left out.

type SiteTripSummary = z.input<typeof siteTripListResponseSchema>['trips'][number];

function isListable(row: OpenTripRow): row is OpenTripRow & { slug: string } {
  return Boolean(row.slug) && isBookingPageOpen(row.trip_booking_settings, row.start_date);
}

// The trip's own modal config, else the organisation's: the booking page's rule.
function modalConfigOf(row: OpenTripRow, orgSettings: OrgSettings | null): ModalConfig {
  return resolveTripOrOrgValue<ModalConfig>(
    row.trip_booking_settings.modal_config_override as ModalConfig | null,
    orgSettings?.modal_config as ModalConfig | null,
    {},
  );
}

function dialogFieldsOf(row: OpenTripRow, orgSettings: OrgSettings | null) {
  const modalConfig = modalConfigOf(row, orgSettings);
  return {
    ...toSiteCovers(modalConfig, orgSettings),
    gallery_image_urls: toSiteGalleryImageUrls(modalConfig),
    video_url: toSiteVideoUrl(row.trip_booking_settings.modal_config_override),
    promotion_label: toSitePromotion(modalConfig).label,
    texts: toSiteTexts(orgSettings?.modal_config, row.trip_booking_settings.modal_config_override),
  };
}

export async function listOpenTrips(organizationId: string): Promise<SiteTripSummary[]> {
  const rows = (await findOpenTripRows(organizationId)).filter(isListable);
  const tripIds = rows.map((row) => row.id);
  const [minPrices, flightsPerTrip, orgSettings] = await Promise.all([
    findMinPricePerTrip(tripIds),
    findFlightsPerTrip(tripIds),
    findOrganizationBookingSettings(organizationId),
  ]);
  return rows.map((row) => ({
    ...toTripBasics(row, row.trip_booking_settings.is_sold_out),
    from_price_cents: nullableCentsOf(minPrices.get(row.id)),
    ...dialogFieldsOf(row, orgSettings),
    flights: toFlightsSummary(flightsPerTrip.get(row.id) ?? []),
  }));
}
