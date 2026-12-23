import 'server-only';

import { findItinerary } from '@/lib/repositories/sites/site-itinerary-repository';
import {
  findAccommodations,
  findOfferedRoomTypes,
  findOrganizationBookingSettings,
  findTripBySlug,
  findTripSettings,
  type SiteAccommodationRow,
  type SiteTripRow,
} from '@/lib/repositories/sites/site-trip-repository';
import {
  type OrgSettings,
  resolveBookingConfigValues,
  resolveExtrasConfig,
  type TripSettings,
} from '@/lib/services/booking/booking-page-config';
import { isBookingPageOpen } from '@/lib/services/booking/booking-page-open';
import { groupRoomTypes } from '@/lib/services/booking/room-type-grouping';
import { fetchProcessorMethodSettings } from '@/lib/services/payments/fetch-processor-method-settings';
import { resolveTripTemplate } from '@/lib/utils/template-utils';
import { standardHotels } from '@/lib/utils/upgrade-hotels';

import { toSiteAccommodation, toSiteItinerary } from './site-itinerary-mappers';
import {
  toSiteCovers,
  toSiteFaq,
  toSiteGalleryImageUrls,
  toSitePromotion,
  toSiteTexts,
  toSiteVideoUrl,
} from './site-trip-content-mappers';
import {
  toSiteExtras,
  toSitePaymentMethods,
  toSitePersonType,
  toSiteRoomType,
} from './site-trip-offer-mappers';
import { toTripBasics } from './site-trip-summary';

import type { SiteItineraryRows } from '@/lib/repositories/sites/site-itinerary-repository';
import type { siteTripDetailResponseSchema } from '@/lib/validations/sites-v1-response.schema';
import type { z } from 'zod';

// Card #756: GET /trips/{tripSlug}. Everything the booking page shows for one
// open trip of the key's organization, resolved with the page's own rules.
// Unknown slug, another organization's trip, no settings row or a closed
// trip all answer null (404).

type SiteTripDetail = z.input<typeof siteTripDetailResponseSchema>;

interface OpenTrip {
  trip: SiteTripRow & { slug: string };
  tripSettings: TripSettings;
}

/** The trip of the organization with exactly this slug, only while its booking page is open. */
export async function findOpenTrip(input: {
  organizationId: string;
  slug: string;
}): Promise<OpenTrip | null> {
  const trip = await findTripBySlug(input);
  if (!trip?.slug) {
    return null;
  }
  const tripSettings = await findTripSettings(trip.id);
  if (!tripSettings || !isBookingPageOpen(tripSettings, trip.start_date)) {
    return null;
  }
  return { trip: trip as SiteTripRow & { slug: string }, tripSettings };
}

async function loadTripRows(tripId: string) {
  const [allAccommodations, itinerary] = await Promise.all([
    findAccommodations(tripId),
    findItinerary(tripId),
  ]);
  // Card #802: one stay per hotel block; rooms and prices come from the standard hotels only.
  const accommodations = standardHotels(allAccommodations);
  const roomTypes = await findOfferedRoomTypes(accommodations.map((row) => row.id));
  return { accommodations, itinerary, roomTypes };
}

function resolveLongInfoHtml(
  longInfo: string | null,
  trip: SiteTripRow,
  rows: { accommodations: SiteAccommodationRow[]; itinerary: SiteItineraryRows },
): string | null {
  if (!longInfo) {
    return null;
  }
  return resolveTripTemplate({
    template: longInfo,
    trip: trip as unknown as Record<string, unknown>,
    accommodations: rows.accommodations as Parameters<
      typeof resolveTripTemplate
    >[0]['accommodations'],
    flights: rows.itinerary.flights as unknown as Parameters<
      typeof resolveTripTemplate
    >[0]['flights'],
    extras: [],
  });
}

function offeredRoomTypes(
  rows: Awaited<ReturnType<typeof loadTripRows>>,
  settings: { trip: TripSettings; organization: OrgSettings | null },
) {
  return groupRoomTypes({
    roomTypesData: rows.roomTypes,
    tripRoomtypesConfig: settings.trip.roomtypes_config_override ?? null,
    orgRoomtypesConfig: settings.organization?.roomtypes_config ?? null,
    defaultRoomConfig: settings.organization?.default_room_config ?? null,
  });
}

export async function loadOpenTripDetail(input: {
  organizationId: string;
  slug: string;
}): Promise<SiteTripDetail | null> {
  const open = await findOpenTrip(input);
  if (!open) {
    return null;
  }
  const [orgSettings, processorSettings, rows] = await Promise.all([
    findOrganizationBookingSettings(input.organizationId),
    fetchProcessorMethodSettings(input.organizationId),
    loadTripRows(open.trip.id),
  ]);
  const config = resolveBookingConfigValues(open.tripSettings, orgSettings, processorSettings);
  const settings = { trip: open.tripSettings, organization: orgSettings };
  return {
    trip: {
      ...toTripBasics(open.trip, config.isSoldOut),
      ...toSiteCovers(config.modalConfig, orgSettings),
      texts: toSiteTexts(orgSettings?.modal_config, open.tripSettings.modal_config_override),
      video_url: toSiteVideoUrl(open.tripSettings.modal_config_override),
    },
    person_types: config.personTypes.map(toSitePersonType),
    room_types: offeredRoomTypes(rows, settings).map(toSiteRoomType),
    extras: toSiteExtras(resolveExtrasConfig(open.tripSettings, orgSettings)),
    deposit: { enabled: config.depositEnabled, percentage: config.depositPercentage },
    payment_methods: toSitePaymentMethods(config.paymentProviders),
    promotion: toSitePromotion(config.modalConfig),
    faq: toSiteFaq(config.faq),
    gallery_image_urls: toSiteGalleryImageUrls(config.modalConfig),
    long_info_html: resolveLongInfoHtml(config.longInfo, open.trip, rows) || null,
    accommodations: rows.accommodations.map(toSiteAccommodation),
    itinerary: toSiteItinerary(rows.itinerary),
  };
}
