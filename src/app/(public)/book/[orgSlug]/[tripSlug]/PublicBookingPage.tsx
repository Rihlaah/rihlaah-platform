import { cache, createElement } from 'react';
import { Roboto } from 'next/font/google';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { fetchOrgAnalyticsConfig } from '@/lib/analytics/fetch-org-analytics-config';
import { todayInTimeZone } from '@/lib/helpers/trip-archive';
import { formatCalendarDate, formatNumber } from '@/lib/i18n/format';
import { type EnabledLocale } from '@/lib/i18n/locale-registry';
import { getAppLocale } from '@/lib/i18n/server/app-locale';
import { readCspNonce } from '@/lib/security/csp-nonce';
import {
  type BookingConfigValues,
  type BrandingValues,
  type ExtraConfig,
  type OrgSettings,
  resolveBookingConfigValues,
  resolveBrandingValues,
  resolveExtrasConfig,
  type TripSettings,
} from '@/lib/services/booking/booking-page-config';
import { isBookingPageOpen } from '@/lib/services/booking/booking-page-open';
import { fetchCheckoutTemplate } from '@/lib/services/booking/checkout-template-resolver';
import { fetchOrgFavicon } from '@/lib/services/booking/fetch-org-favicon';
import { PENDING_BOOKING_COOKIE } from '@/lib/services/booking/pending-booking-cookie';
import {
  findPendingBookingNotice,
  type PendingBookingNotice as PendingBookingNoticeData,
} from '@/lib/services/booking/pending-booking-service';
import {
  calculateDurationDays,
  type GroupedRoomType,
  groupRoomTypes,
  type RoomTypeRecord,
} from '@/lib/services/booking/room-type-grouping';
import { fetchProcessorMethodSettings } from '@/lib/services/payments/fetch-processor-method-settings';
import { arePublicPagesOff } from '@/lib/services/sites/public-pages-rule';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { buildCanonicalBookingUrl, shortenMetaDescription } from '@/lib/utils/booking-page-meta';
import { buildBookingPageTitle } from '@/lib/utils/booking-page-title';
import { isCelebrityHajjTemplate } from '@/lib/utils/checkout-templates';
import { orgFaviconMetadata } from '@/lib/utils/org-favicon';
import {
  ORGANIZATION_FOOTER_COLUMNS,
  type OrganizationFooterRow,
  toOrganizationFooterDetails,
} from '@/lib/utils/organization-footer-details';
import { resolveTripTemplate } from '@/lib/utils/template-utils';
import { UMRAH_TRIP_TYPE } from '@/lib/utils/trip-type';
import { standardHotels, timelineStays, withUpgradeStays } from '@/lib/utils/upgrade-hotels';
import DesktopBookingView from '@/components/booking/DesktopBookingView';
import MobileBookingView from '@/components/booking/MobileBookingView';
import OrgAnalytics from '@/components/booking/OrgAnalytics';
import PendingBookingNotice from '@/components/booking/PendingBookingNotice';
import {
  type CustomCheckoutTemplateProps,
  resolveCustomTemplate,
} from '@/components/booking/templates/TemplateRegistry';
import PublicPageLayout from '@/components/public/PublicPageLayout';

import type { OrgAnalyticsConfig } from '@/lib/analytics/org-analytics-mode';
import type { Metadata } from 'next';

const roboto = Roboto({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
});

interface PageProps {
  params: Promise<{
    orgSlug: string;
    tripSlug: string;
  }>;
}

interface OrganizationRecord {
  id: string;
}

interface TripRecord {
  id: string;
  trip_name: string;
  trip_code: string;
  start_date: string;
  end_date: string;
  description: string;
  /** Card #766: a Hajj trip has no booking page. */
  type?: string | null;
}

interface AccommodationRecord {
  id: string;
  city: string;
  hotel_name: string;
  check_in_date: string;
  first_night_date?: string | null;
  check_out_date: string;
  /** Card #801: set on an upgrade hotel. */
  upgrade_of_id?: string | null;
  [key: string]: unknown;
}

interface OrganizationData extends OrganizationFooterRow {
  company_name: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
}

const TRIP_SELECT_FIELDS = 'id, trip_name, trip_code, start_date, end_date, description, type';

async function loadOrganizationBySlug(orgSlug: string): Promise<OrganizationRecord | null> {
  const supabase = getSupabaseAdmin();

  const { data: orgBySlug, error: slugError } = await supabase
    .from('organizations')
    .select('id')
    .eq('slug', orgSlug)
    .eq('status', 'active')
    .maybeSingle();

  if (orgBySlug && !slugError) {
    return orgBySlug;
  }

  const { data: orgByName, error: nameError } = await supabase
    .from('organizations')
    .select('id')
    .ilike('company_name', orgSlug)
    .eq('status', 'active')
    .maybeSingle();

  return orgByName && !nameError ? orgByName : null;
}

// generateMetadata and the page body resolve the same organization and trip.
// React's cache() dedupes those lookups within one request, so the dynamic
// page title costs no extra database round-trips.
const findOrganizationBySlug = cache(loadOrganizationBySlug);

// Card #756: an organization whose website runs on the site API has no Rihlaah booking page. The
// page and its metadata both ask, so the answer is read once per request.
const hasNoPublicPages = cache(arePublicPagesOff);

async function loadTripBySlug(
  tripSlug: string,
  organizationId: string,
): Promise<TripRecord | null> {
  const supabase = getSupabaseAdmin();

  const { data: tripBySlug, error: slugError } = await supabase
    .from('trips')
    .select(TRIP_SELECT_FIELDS)
    .eq('slug', tripSlug)
    .eq('organization_id', organizationId)
    .maybeSingle();

  if (tripBySlug && !slugError) {
    return tripBySlug as TripRecord;
  }

  const { data: tripByCode, error: codeError } = await supabase
    .from('trips')
    .select(TRIP_SELECT_FIELDS)
    .eq('trip_code', tripSlug)
    .eq('organization_id', organizationId)
    .maybeSingle();

  if (tripByCode && !codeError) {
    return tripByCode as TripRecord;
  }

  const { data: tripByName, error: nameError } = await supabase
    .from('trips')
    .select(TRIP_SELECT_FIELDS)
    .ilike('trip_name', `%${tripSlug}%`)
    .eq('organization_id', organizationId)
    .maybeSingle();

  return tripByName && !nameError ? (tripByName as TripRecord) : null;
}

const findTripBySlug = cache(loadTripBySlug);

// Card #703: in the language of the request (Dutch on a custom-template page).
function formatTripDate(dateString: string | null, locale: EnabledLocale): string {
  return dateString ? formatCalendarDate(dateString, locale) : '';
}

function formatMinPrice(roomtypes: GroupedRoomType[], locale: EnabledLocale): string {
  const minPrice =
    roomtypes.length > 0
      ? Math.min(...roomtypes.map((roomType) => roomType.price_per_person || 0))
      : 0;

  return formatNumber(minPrice, locale, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

async function loadOrganizationData(organizationId: string): Promise<OrganizationData | null> {
  const supabase = getSupabaseAdmin();
  // Note: organizations has no website column; selecting one errors the whole
  // query and silently dropped the org name/phone/email on this page.
  const { data } = await supabase
    .from('organizations')
    .select(`company_name, email, phone, ${ORGANIZATION_FOOTER_COLUMNS}`)
    .eq('id', organizationId)
    .single();
  return data ? ({ ...data, website: null } as OrganizationData) : null;
}

const fetchOrganizationData = cache(loadOrganizationData);

interface SiblingTripRecord {
  id: string;
  trip_name: string;
  slug: string | null;
  start_date: string;
  end_date: string;
}

async function fetchBookableSiblingTrips(
  organizationId: string,
  currentTripId: string,
): Promise<SiblingTripRecord[]> {
  const supabase = getSupabaseAdmin();
  // Card #563: a trip starting today has departed (Amsterdam date) and is closed.
  const today = todayInTimeZone();
  const { data } = await supabase
    .from('trips')
    .select(
      'id, trip_name, slug, start_date, end_date, trip_booking_settings!inner(enable_booking_url, trip_is_bookable)',
    )
    .eq('organization_id', organizationId)
    .neq('id', currentTripId)
    .eq('type', UMRAH_TRIP_TYPE)
    .eq('trip_booking_settings.enable_booking_url', true)
    .eq('trip_booking_settings.trip_is_bookable', true)
    .gt('start_date', today)
    .order('start_date', { ascending: true })
    .limit(4);
  return (data as SiblingTripRecord[] | null) ?? [];
}

async function fetchMinPricePerTrip(tripIds: string[]): Promise<Map<string, number>> {
  const minPrices = new Map<string, number>();
  if (tripIds.length === 0) {
    return minPrices;
  }
  const supabase = getSupabaseAdmin();
  const { data: accommodations } = await supabase
    .from('trip_accommodations')
    // `*` so the read keeps working on a database without the upgrade column.
    .select('*')
    .in('trip_id', tripIds);
  // Card #802: the price of a trip comes from its standard hotels only.
  const accommodationList = standardHotels(
    (accommodations as { id: string; trip_id: string; upgrade_of_id?: string | null }[] | null) ??
      [],
  );
  if (accommodationList.length === 0) {
    return minPrices;
  }
  const { data: rooms } = await supabase
    .from('room_type_counts')
    .select('accommodation_id, price_per_person')
    .in(
      'accommodation_id',
      accommodationList.map((accommodation) => accommodation.id),
    )
    .gt('price_per_person', 0)
    .eq('is_bookable', true);
  const accommodationToTrip = new Map(
    accommodationList.map((accommodation) => [accommodation.id, accommodation.trip_id]),
  );
  for (const room of (rooms as { accommodation_id: string; price_per_person: number }[] | null) ??
    []) {
    const tripId = accommodationToTrip.get(room.accommodation_id);
    if (!tripId) {
      continue;
    }
    const current = minPrices.get(tripId);
    if (current === undefined || room.price_per_person < current) {
      minPrices.set(tripId, room.price_per_person);
    }
  }
  return minPrices;
}

async function fetchSiblingTrips(
  organizationId: string,
  currentTripId: string,
): Promise<CustomCheckoutTemplateProps['siblingTrips']> {
  const siblings = (await fetchBookableSiblingTrips(organizationId, currentTripId)).filter(
    (sibling) => !!sibling.slug,
  );
  const minPrices = await fetchMinPricePerTrip(siblings.map((sibling) => sibling.id));
  return siblings.map((sibling) => ({
    slug: sibling.slug as string,
    tripName: sibling.trip_name,
    startDate: sibling.start_date,
    endDate: sibling.end_date,
    durationDays: calculateDurationDays(sibling.start_date, sibling.end_date),
    minPrice: minPrices.get(sibling.id) ?? null,
  }));
}

async function fetchOrgSettings(organizationId: string): Promise<OrgSettings | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('organization_booking_settings')
    .select(
      'branding_background_color, branding_header_background_color, branding_logo_url, branding_secondary_color, branding_header_image_url, branding_text_color, branding_button_color, modal_config, longinfo_default, faq_default, persons_config, deposit_enabled_default, deposit_percentage_default, roomtypes_config, default_room_config, extras_config, payment_providers_default',
    )
    .eq('organization_id', organizationId)
    .maybeSingle();
  return data as OrgSettings | null;
}

async function loadTripSettings(tripId: string): Promise<TripSettings | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('trip_booking_settings')
    .select(
      'modal_config_override, longinfo_override, faq, persons_config_override, deposit_enabled, deposit_percentage, roomtypes_config_override, extras_config_override, payment_providers, enable_booking_url, trip_is_bookable, is_sold_out',
    )
    .eq('trip_id', tripId)
    .maybeSingle();
  return data as TripSettings | null;
}

const fetchTripSettings = cache(loadTripSettings);

async function fetchAccommodations(tripId: string): Promise<AccommodationRecord[]> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from('trip_accommodations').select('*').eq('trip_id', tripId);
  return (data as AccommodationRecord[]) || [];
}

async function fetchRoomTypes(accommodationIds: string[]): Promise<RoomTypeRecord[]> {
  if (accommodationIds.length === 0) {
    return [];
  }
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('room_type_counts')
    .select('*')
    .in('accommodation_id', accommodationIds)
    .gt('price_per_person', 0)
    .eq('is_bookable', true);
  return (data as RoomTypeRecord[]) || [];
}

async function fetchTripItinerary(tripId: string) {
  const supabase = getSupabaseAdmin();
  const [flightsResult, transportResult, activitiesResult] = await Promise.all([
    supabase
      .from('trip_flights')
      // The embedded airport row gives stopover labels the bare city (card #601); the airline
      // row gives its logo and IATA code for the flight strip, and the departure airport row
      // its three-letter code (card #757).
      .select(
        '*, departure_airport_ref:airports!departure_airport_id(city, iata_code), arrival_airport_ref:airports!arrival_airport_id(city, iata_code), airline_ref:airlines!airline_id(iata_code, image_url)',
      )
      .eq('trip_id', tripId)
      .order('flight_type', { ascending: true })
      .order('leg_order', { ascending: true }),
    supabase
      .from('trip_transport')
      .select('*')
      .eq('trip_id', tripId)
      .order('transport_date', { ascending: true })
      .order('transport_time', { ascending: true }),
    supabase
      .from('activities')
      .select('*')
      .eq('trip_id', tripId)
      .order('date', { ascending: true }),
  ]);
  return {
    flights: flightsResult.data || [],
    transport: transportResult.data || [],
    activities: activitiesResult.data || [],
  };
}

function computeTripDateInfo(trip: TripRecord, locale: EnabledLocale) {
  return {
    formattedStartDate: formatTripDate(trip.start_date, locale),
    formattedEndDate: formatTripDate(trip.end_date, locale),
    durationDays: calculateDurationDays(trip.start_date, trip.end_date),
  };
}

function computePriceInfo(roomtypes: GroupedRoomType[], locale: EnabledLocale) {
  const minPrice =
    roomtypes.length > 0 ? Math.min(...roomtypes.map((rt) => rt.price_per_person || 0)) : 0;
  return { minPrice, formattedPrice: formatMinPrice(roomtypes, locale) };
}

function buildBookingViewProps(params: {
  locale: EnabledLocale;
  trip: TripRecord;
  organization: OrganizationRecord;
  tripSlug: string;
  branding: BrandingValues;
  bookingConfig: BookingConfigValues;
  roomtypes: GroupedRoomType[];
  extrasConfig: ExtraConfig[];
  accommodations: AccommodationRecord[];
  flights: Record<string, unknown>[];
  transport: Record<string, unknown>[];
  activities: Record<string, unknown>[];
  resolvedLongInfo: string | null;
}) {
  const { trip, organization, branding, bookingConfig, roomtypes, extrasConfig } = params;

  return {
    trip,
    ...computeTripDateInfo(trip, params.locale),
    ...computePriceInfo(roomtypes, params.locale),
    headerImageUrl: branding.headerImageUrl,
    secondaryColor: branding.secondaryColor,
    textColor: branding.textColor,
    backgroundColor: branding.backgroundColor,
    buttonColor: branding.buttonColor,
    headerBackgroundColor: branding.headerBackgroundColor,
    modalConfig: bookingConfig.modalConfig,
    texts: bookingConfig.texts,
    longInfo: params.resolvedLongInfo,
    faq: bookingConfig.faq,
    flights: params.flights,
    accommodations: params.accommodations,
    transport: params.transport,
    activities: params.activities,
    personTypes: bookingConfig.personTypes,
    depositEnabled: bookingConfig.depositEnabled,
    depositPercentage: bookingConfig.depositPercentage,
    paymentProviders: bookingConfig.paymentProviders,
    roomtypes,
    extras: extrasConfig,
    tripId: trip.id,
    tripSlug: params.tripSlug,
    organizationId: organization.id,
    isSoldOut: bookingConfig.isSoldOut,
  };
}

function companyNameOf(organizationData: OrganizationData | null): string {
  return organizationData?.company_name ?? '';
}

async function fetchBookingData(
  trip: TripRecord,
  tripSettings: TripSettings,
  orgSettings: OrgSettings | null,
) {
  const accommodations = await fetchAccommodations(trip.id);
  // Card #802: room types come from the standard hotels only.
  const accommodationIds = standardHotels(accommodations).map((acc) => acc.id);
  const roomTypesData = await fetchRoomTypes(accommodationIds);

  const roomtypes = groupRoomTypes({
    roomTypesData,
    tripRoomtypesConfig: tripSettings?.roomtypes_config_override ?? null,
    orgRoomtypesConfig: orgSettings?.roomtypes_config ?? null,
    defaultRoomConfig: orgSettings?.default_room_config ?? null,
  });

  const itinerary = await fetchTripItinerary(trip.id);

  return { accommodations, roomtypes, ...itinerary };
}

function resolveLongInfo(params: {
  longInfo: string | null;
  trip: TripRecord;
  accommodations: AccommodationRecord[];
  flights: Record<string, unknown>[];
}) {
  if (!params.longInfo) {
    return null;
  }
  return resolveTripTemplate({
    template: params.longInfo,
    trip: params.trip,
    accommodations: params.accommodations,
    flights: params.flights as Parameters<typeof resolveTripTemplate>[0]['flights'],
    extras: [],
  });
}

function BookingPageWithAnalytics({
  analyticsConfig,
  cspNonce,
  pageContent,
}: {
  analyticsConfig: OrgAnalyticsConfig;
  cspNonce: string | undefined;
  pageContent: React.ReactElement;
}) {
  return (
    <>
      {/* Must stay first: its loader effect has to run before the booking tree's view_item effect. */}
      <OrgAnalytics {...analyticsConfig} nonce={cspNonce} />
      {pageContent}
    </>
  );
}

function BookingPageLayout({
  branding,
  organizationName,
  organizationData,
  bookingViewProps,
}: {
  branding: BrandingValues;
  organizationName: string;
  organizationData: OrganizationData | null;
  bookingViewProps: ReturnType<typeof buildBookingViewProps>;
}) {
  return (
    <div className={roboto.className}>
      <PublicPageLayout
        settings={{
          branding_primary_color: branding.buttonColor,
          branding_header_background_color: branding.headerBackgroundColor,
          branding_background_color: branding.backgroundColor,
          branding_logo_url: branding.logoUrl,
        }}
        organization={{
          company_name: organizationName,
          email: organizationData?.email ?? null,
          phone: organizationData?.phone ?? null,
        }}
        maxWidth="max-w-7xl"
        useWhiteCard={false}
        showLanguageSwitcher
      >
        <div className="block lg:hidden">
          <MobileBookingView {...bookingViewProps} />
        </div>
        <div className="hidden lg:block">
          <DesktopBookingView {...bookingViewProps} />
        </div>
      </PublicPageLayout>
    </div>
  );
}

function buildCustomTemplateProps(params: {
  trip: TripRecord;
  orgSlug: string;
  organization: OrganizationRecord;
  organizationData: OrganizationData | null;
  branding: BrandingValues;
  bookingConfig: BookingConfigValues;
  bookingViewProps: ReturnType<typeof buildBookingViewProps>;
  resolvedLongInfo: string | null;
  siblingTrips: CustomCheckoutTemplateProps['siblingTrips'];
}): CustomCheckoutTemplateProps {
  const { trip, bookingViewProps, bookingConfig } = params;
  return {
    trip,
    durationDays: bookingViewProps.durationDays,
    formattedPrice: bookingViewProps.formattedPrice,
    modalConfig: bookingViewProps.modalConfig,
    texts: bookingConfig.texts,
    longInfo: params.resolvedLongInfo,
    faq: (bookingConfig.faq as CustomCheckoutTemplateProps['faq']) ?? null,
    flights: bookingViewProps.flights as CustomCheckoutTemplateProps['flights'],
    personTypes: bookingConfig.personTypes,
    depositEnabled: bookingConfig.depositEnabled,
    depositPercentage: bookingConfig.depositPercentage,
    paymentProviders: bookingConfig.paymentProviders,
    roomtypes: bookingViewProps.roomtypes,
    extras: bookingViewProps.extras as CustomCheckoutTemplateProps['extras'],
    tripId: trip.id,
    organizationId: params.organization.id,
    isSoldOut: bookingConfig.isSoldOut,
    headerImageUrl: params.branding.headerImageUrl,
    org: {
      companyName: params.organizationData?.company_name ?? '',
      phone: params.organizationData?.phone ?? null,
      email: params.organizationData?.email ?? null,
      website: params.organizationData?.website ?? null,
      logoUrl: params.branding.logoUrl,
      ...toOrganizationFooterDetails(params.organizationData),
    },
    siblingTrips: params.siblingTrips,
    orgSlug: params.orgSlug,
    tripSlug: bookingViewProps.tripSlug,
  };
}

function buildViewPropsFromBookingData(params: {
  locale: EnabledLocale;
  trip: TripRecord;
  organization: OrganizationRecord;
  tripSlug: string;
  branding: BrandingValues;
  bookingConfig: BookingConfigValues;
  bookingData: NonNullable<Awaited<ReturnType<typeof fetchBookingData>>>;
  extrasConfig: ExtraConfig[];
  resolvedLongInfo: string | null;
}) {
  const { bookingData } = params;
  return buildBookingViewProps({
    locale: params.locale,
    trip: params.trip,
    organization: params.organization,
    tripSlug: params.tripSlug,
    branding: params.branding,
    bookingConfig: params.bookingConfig,
    roomtypes: bookingData.roomtypes,
    extrasConfig: withUpgradeStays(params.extrasConfig, bookingData.accommodations),
    accommodations: timelineStays(bookingData.accommodations, params.extrasConfig),
    flights: bookingData.flights,
    transport: bookingData.transport,
    activities: bookingData.activities,
    resolvedLongInfo: params.resolvedLongInfo,
  });
}

async function renderCustomCheckout(params: {
  trip: TripRecord;
  orgSlug: string;
  organization: OrganizationRecord;
  organizationData: OrganizationData | null;
  branding: BrandingValues;
  bookingConfig: BookingConfigValues;
  bookingViewProps: ReturnType<typeof buildBookingViewProps>;
  resolvedLongInfo: string | null;
}): Promise<React.ReactElement | null> {
  const CustomTemplate = resolveCustomTemplate(await fetchCheckoutTemplate(params.organization.id));
  if (!CustomTemplate) {
    return null;
  }
  const siblingTrips = await fetchSiblingTrips(params.organization.id, params.trip.id);
  const templateProps = buildCustomTemplateProps({ ...params, siblingTrips });
  // createElement instead of JSX: the component reference comes from a module-level
  // registry, which the react-hooks/static-components heuristic cannot see.
  return createElement(CustomTemplate, templateProps);
}

async function resolveBookingPageData(
  trip: NonNullable<Awaited<ReturnType<typeof findTripBySlug>>>,
  organization: NonNullable<Awaited<ReturnType<typeof findOrganizationBySlug>>>,
  orgSettings: Awaited<ReturnType<typeof fetchOrgSettings>>,
) {
  const [tripSettings, processorSettings] = await Promise.all([
    fetchTripSettings(trip.id),
    fetchProcessorMethodSettings(organization.id),
  ]);
  const bookingData = tripSettings ? await fetchBookingData(trip, tripSettings, orgSettings) : null;
  const branding = resolveBrandingValues(orgSettings);
  const bookingConfig = resolveBookingConfigValues(tripSettings, orgSettings, processorSettings);
  const extrasConfig = resolveExtrasConfig(tripSettings, orgSettings);
  const resolvedLongInfo = resolveLongInfo({
    longInfo: bookingConfig.longInfo,
    trip,
    accommodations: bookingData?.accommodations ?? [],
    flights: bookingData?.flights ?? [],
  });
  return { tripSettings, bookingData, branding, bookingConfig, extrasConfig, resolvedLongInfo };
}

// Card #452: the unpaid booking this device made for the trip, if any. A
// failure here must never take the booking page down, so it only logs.
async function loadPendingBookingNotice(tripId: string): Promise<PendingBookingNoticeData | null> {
  try {
    const cookieValue = (await cookies()).get(PENDING_BOOKING_COOKIE)?.value;
    return cookieValue ? await findPendingBookingNotice(cookieValue, tripId) : null;
  } catch (error) {
    console.error('[booking page] pending booking lookup failed', {
      message: error instanceof Error ? error.message : String(error),
    });
    return null;
  }
}

// An unresolvable organization or trip answers with the not-found page (404); returning empty
// metadata there leaves the root layout's "Rihlaah" title in place rather than
// emitting a half-built title.
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { orgSlug, tripSlug } = await params;

  const organization = await findOrganizationBySlug(orgSlug);
  if (!organization || (await hasNoPublicPages(organization.id))) {
    return {};
  }

  const [organizationData, trip, faviconUrl] = await Promise.all([
    fetchOrganizationData(organization.id),
    findTripBySlug(tripSlug, organization.id),
    fetchOrgFavicon(organization.id),
  ]);

  // A trip whose booking URL is switched off (or that has departed) also answers with the
  // not-found page, so it must not advertise its name in the tab — the org-branded
  // not-found page is titled with the company alone.
  const tripSettings = trip ? await fetchTripSettings(trip.id) : null;
  const isBookable = isBookingPageOpen(tripSettings, trip);

  const title = buildBookingPageTitle(
    isBookable ? trip?.trip_name : null,
    organizationData?.company_name,
  );
  // The org's own favicon applies to every page of a known org, including its
  // not-found page (unknown trip or booking switched off).
  const tripHead = await celebrityTripHead(organization.id, isBookable ? trip : null, {
    orgSlug,
    tripSlug,
  });
  return { ...(title ? { title } : {}), ...tripHead, ...orgFaviconMetadata(faviconUrl) };
}

// Card #757: the Celebrity trip page describes itself and names its own URL, like the live page.
// Other templates keep the general description.
async function celebrityTripHead(
  organizationId: string,
  trip: TripRecord | null,
  slugs: { orgSlug: string; tripSlug: string },
): Promise<Metadata> {
  if (!trip || !isCelebrityHajjTemplate(await fetchCheckoutTemplate(organizationId))) {
    return {};
  }
  const canonical = buildCanonicalBookingUrl({
    appOrigin: process.env.NEXT_PUBLIC_SITE_URL,
    ...slugs,
  });
  const description = shortenMetaDescription(trip.description);
  return {
    ...(description ? { description } : {}),
    ...(canonical ? { alternates: { canonical } } : {}),
  };
}

function renderPendingBookingNotice(
  notice: PendingBookingNoticeData | null,
): React.ReactElement | null {
  return notice ? <PendingBookingNotice {...notice} /> : null;
}

// eslint-disable-next-line max-lines-per-function -- sequential page orchestration
export default async function PublicBookingPage({ params }: PageProps) {
  const { orgSlug, tripSlug } = await params;

  const organization = await findOrganizationBySlug(orgSlug);
  if (!organization || (await hasNoPublicPages(organization.id))) {
    notFound();
  }

  const [organizationData, orgSettings, analyticsConfig, cspNonce] = await Promise.all([
    fetchOrganizationData(organization.id),
    fetchOrgSettings(organization.id),
    fetchOrgAnalyticsConfig(organization.id),
    readCspNonce(),
  ]);

  const organizationName = companyNameOf(organizationData);

  const trip = await findTripBySlug(tripSlug, organization.id);
  if (!trip) {
    notFound();
  }

  const { tripSettings, bookingData, branding, bookingConfig, extrasConfig, resolvedLongInfo } =
    await resolveBookingPageData(trip, organization, orgSettings);

  if (!isBookingPageOpen(tripSettings, trip) || !bookingData) {
    notFound();
  }

  const bookingViewProps = buildViewPropsFromBookingData({
    locale: await getAppLocale(),
    trip,
    organization,
    tripSlug,
    branding,
    bookingConfig,
    bookingData,
    extrasConfig,
    resolvedLongInfo,
  });

  const pendingBookingNotice = await loadPendingBookingNotice(trip.id);

  const customCheckoutPage = await renderCustomCheckout({
    trip,
    orgSlug,
    organization,
    organizationData,
    branding,
    bookingConfig,
    bookingViewProps,
    resolvedLongInfo,
  });

  const defaultPageContent = (
    <BookingPageLayout
      branding={branding}
      organizationName={organizationName}
      organizationData={organizationData}
      bookingViewProps={bookingViewProps}
    />
  );

  return (
    <BookingPageWithAnalytics
      analyticsConfig={analyticsConfig}
      cspNonce={cspNonce}
      pageContent={
        <>
          {renderPendingBookingNotice(pendingBookingNotice)}
          {customCheckoutPage ?? defaultPageContent}
        </>
      }
    />
  );
}
