import 'server-only';

import { hasTripDeparted } from '@/lib/helpers/trip-departure';
import { findFlightsPerTrip } from '@/lib/repositories/sites/site-itinerary-repository';
import {
  findMinPricePerTrip,
  findOpenTripRows,
  findOrganizationBookingSettings,
  type OpenTripRow,
  type TripListScope,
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

// Card #756: GET /trips. By default every open trip of the key's organization:
// both booking switches on and not departed (isBookingPageOpen, the booking
// page's own rule). The scope adds past trips and trips that are not bookable,
// each marked by booking_open / has_departed so the site can filter itself. A
// trip without a slug has no URL and is left out.

type SiteTripSummary = z.input<typeof siteTripListResponseSchema>['trips'][number];

function isListable(row: OpenTripRow, scope: TripListScope): row is OpenTripRow & { slug: string } {
  if (!row.slug) {
    return false;
  }
  const departed = hasTripDeparted(row.start_date);
  // Backend #579 switches trip_is_bookable off at departure, so a departed trip counts as open
  // when its booking URL switch is on.
  const bookable = row.trip_booking_settings.trip_is_bookable || departed;
  const switchesOn = Boolean(row.trip_booking_settings.enable_booking_url && bookable);
  return (scope.includeClosed || switchesOn) && (scope.includePast || !departed);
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

export async function listOpenTrips(
  organizationId: string,
  scope: TripListScope = {},
): Promise<SiteTripSummary[]> {
  const rows = (await findOpenTripRows(organizationId, scope)).filter((row) =>
    isListable(row, scope),
  );
  const tripIds = rows.map((row) => row.id);
  const [minPrices, flightsPerTrip, orgSettings] = await Promise.all([
    findMinPricePerTrip(tripIds),
    findFlightsPerTrip(tripIds),
    findOrganizationBookingSettings(organizationId),
  ]);
  return rows.map((row) => ({
    ...toTripBasics(row, row.trip_booking_settings.is_sold_out),
    booking_open: isBookingPageOpen(row.trip_booking_settings, row.start_date),
    has_departed: hasTripDeparted(row.start_date),
    from_price_cents: nullableCentsOf(minPrices.get(row.id)),
    ...dialogFieldsOf(row, orgSettings),
    flights: toFlightsSummary(flightsPerTrip.get(row.id) ?? []),
  }));
}
