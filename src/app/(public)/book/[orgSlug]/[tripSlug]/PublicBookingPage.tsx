import { cache, createElement } from 'react';
import { Roboto } from 'next/font/google';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';

import { fetchOrgAnalyticsConfig } from '@/lib/analytics/fetch-org-analytics-config';
import { todayInTimeZone } from '@/lib/helpers/trip-archive';
import { readCspNonce } from '@/lib/security/csp-nonce';
import { isBookingPageOpen } from '@/lib/services/booking/booking-page-open';
import { fetchCheckoutTemplate } from '@/lib/services/booking/checkout-template-resolver';
import { fetchOrgFavicon } from '@/lib/services/booking/fetch-org-favicon';
import { PENDING_BOOKING_COOKIE } from '@/lib/services/booking/pending-booking-cookie';
import {
  findPendingBookingNotice,
  type PendingBookingNotice as PendingBookingNoticeData,
} from '@/lib/services/booking/pending-booking-service';
import { resolveRoomTypeDescriptions } from '@/lib/services/booking/room-type-description-resolver';
import { fetchProcessorMethodSettings } from '@/lib/services/payments/fetch-processor-method-settings';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { type PersonTypeConfig, resolvePersonTypes } from '@/lib/types/person-type';
import { buildBookingPageTitle } from '@/lib/utils/booking-page-title';
import { orgFaviconMetadata } from '@/lib/utils/org-favicon';
import {
  filterMethodsForProcessor,
  type ProcessorMethodSettings,
} from '@/lib/utils/payment-provider-enablement';
import { resolveTripTemplate } from '@/lib/utils/template-utils';
import BookingWelcomeText from '@/components/booking/BookingWelcomeText';
import DesktopBookingView from '@/components/booking/DesktopBookingView';
import MobileBookingView from '@/components/booking/MobileBookingView';
import OrgAnalytics from '@/components/booking/OrgAnalytics';
import PendingBookingNotice from '@/components/booking/PendingBookingNotice';
import {
  type CustomCheckoutTemplateProps,
  resolveCustomTemplate,
} from '@/components/booking/templates/TemplateRegistry';
import BookingClosed from '@/components/public/BookingClosed';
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
  searchParams?: Promise<{
    checkout_template?: string;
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
}

interface AccommodationRecord {
  id: string;
  city: string;
  hotel_name: string;
  check_in_date: string;
  check_out_date: string;
  [key: string]: unknown;
}

interface RoomTypeConfig {
  name?: string;
  room_type?: string;
  text_field_1?: string | null;
  text_field_2?: string | null;
  text_field_3?: string | null;
  description_1?: string | null;
  description_2?: string | null;
  description_3?: string | null;
  image_url?: string | null;
}

interface RoomTypeRecord {
  id: string;
  room_type: string;
  price_per_person: number;
  is_bookable: boolean;
  accommodation_id: string;
  places?: number | null;
  description_1?: string | null;
  description_2?: string | null;
  description_3?: string | null;
}

interface GroupedRoomType {
  id: string;
  room_type: string;
  price_per_person: number;
  is_bookable: boolean;
  places: number;
  description_1: string | null;
  description_2: string | null;
  description_3: string | null;
  image_url: string | null;
  [key: string]: unknown;
}

interface ExtraConfig {
  code?: string;
  id?: string;
  name?: string;
  [key: string]: unknown;
}

interface OrganizationData {
  company_name: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
}

interface OrgSettings {
  branding_background_color: string | null;
  branding_header_background_color: string | null;
  branding_logo_url: string | null;
  branding_secondary_color: string | null;
  branding_header_image_url: string | null;
  branding_text_color: string | null;
  branding_button_color: string | null;
  modal_config: unknown;
  longinfo_default: string | null;
  welcome_text: string | null;
  faq_default: unknown;
  persons_config: unknown;
  deposit_enabled_default: boolean | null;
  deposit_percentage_default: number | null;
  roomtypes_config: RoomTypeConfig[] | null;
  default_room_config: RoomTypeConfig[] | null;
  extras_config: ExtraConfig[] | null;
  payment_providers_default: Record<string, unknown> | null;
}

interface TripSettings {
  modal_config_override: unknown;
  longinfo_override: string | null;
  faq: unknown;
  persons_config_override: unknown;
  deposit_enabled: boolean | null;
  deposit_percentage: number | null;
  roomtypes_config_override: RoomTypeConfig[] | null;
  extras_config_override: ExtraConfig[] | null;
  payment_providers: Record<string, unknown> | null;
  enable_booking_url: boolean | null;
  trip_is_bookable: boolean | null;
  is_sold_out: boolean | null;
}

interface BrandingValues {
  backgroundColor: string;
  headerBackgroundColor: string;
  logoUrl: string | null;
  secondaryColor: string;
  headerImageUrl: string | null;
  textColor: string;
  buttonColor: string | null;
}

interface ModalConfig {
  promotion_label?: string;
  text_field_1?: string;
  text_field_2?: string;
  text_field_3?: string;
  text_field_4?: string;
  text_field_5?: string;
  [key: string]: string | undefined;
}

interface PaymentProviders {
  ideal?: boolean;
  bancontact?: boolean;
  creditcard?: boolean;
  cash?: boolean;
  [key: string]: boolean | undefined;
}

interface BookingConfigValues {
  modalConfig: ModalConfig;
  longInfo: string | null;
  faq: unknown;
  personTypes: PersonTypeConfig[];
  depositEnabled: boolean;
  depositPercentage: number | null;
  paymentProviders: PaymentProviders;
  isSoldOut: boolean;
}

const TRIP_SELECT_FIELDS = 'id, trip_name, trip_code, start_date, end_date, description';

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

function formatDutchDate(dateString: string | null): string {
  if (!dateString) {
    return '';
  }

  try {
    const date = new Date(dateString);
    return date.toLocaleDateString('nl-NL', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return dateString;
  }
}

function calculateDurationDays(start_date: string, end_date: string): number {
  const startDate = new Date(start_date);
  const endDate = new Date(end_date);
  const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
}

function findRoomTypeConfig(
  configs: RoomTypeConfig[] | null,
  roomTypeName: string,
): RoomTypeConfig | undefined {
  return configs?.find(
    (config) => config.name === roomTypeName || config.room_type === roomTypeName,
  );
}

function resolvePricePerPerson(roomTypes: RoomTypeRecord[]): number {
  const roomTypeWithPrice = roomTypes.find((roomType) => roomType.price_per_person != null);
  return roomTypeWithPrice?.price_per_person ?? roomTypes[0].price_per_person ?? 0;
}

function resolveImageUrl(config: RoomTypeConfig | undefined): string | null {
  return config?.image_url ?? null;
}

// Capacity of one physical room of this type (`room_type_counts.places`).
// Rows written before the column existed fall back to a single place.
function resolvePlaces(roomTypes: RoomTypeRecord[]): number {
  const roomTypeWithPlaces = roomTypes.find((roomType) => roomType.places != null);
  return roomTypeWithPlaces?.places ?? 1;
}

function buildGroupedRoomType(
  roomTypeName: string,
  roomTypes: RoomTypeRecord[],
  config: RoomTypeConfig | undefined,
): GroupedRoomType {
  return {
    id: roomTypes[0].id,
    room_type: roomTypeName,
    price_per_person: resolvePricePerPerson(roomTypes),
    is_bookable: true,
    places: resolvePlaces(roomTypes),
    ...resolveRoomTypeDescriptions(roomTypes, config),
    image_url: resolveImageUrl(config),
  };
}

function groupRoomTypes(params: {
  roomTypesData: RoomTypeRecord[] | null;
  tripRoomtypesConfig: RoomTypeConfig[] | null;
  orgRoomtypesConfig: RoomTypeConfig[] | null;
  defaultRoomConfig: RoomTypeConfig[] | null;
}): GroupedRoomType[] {
  const { roomTypesData, tripRoomtypesConfig, orgRoomtypesConfig, defaultRoomConfig } = params;
  if (!roomTypesData) {
    return [];
  }

  const roomTypeMap = new Map<string, RoomTypeRecord[]>();
  for (const roomType of roomTypesData) {
    const key = roomType.room_type || '';
    if (!roomTypeMap.has(key)) {
      roomTypeMap.set(key, []);
    }
    roomTypeMap.get(key)!.push(roomType);
  }

  const groupedRoomTypes: GroupedRoomType[] = [];
  roomTypeMap.forEach((roomTypes, roomTypeName) => {
    const isAnyBookable = roomTypes.some((roomType) => roomType.is_bookable !== false);
    if (!isAnyBookable) {
      return;
    }

    const config =
      findRoomTypeConfig(tripRoomtypesConfig, roomTypeName) ||
      findRoomTypeConfig(orgRoomtypesConfig, roomTypeName) ||
      findRoomTypeConfig(defaultRoomConfig, roomTypeName);

    groupedRoomTypes.push(buildGroupedRoomType(roomTypeName, roomTypes, config));
  });

  return groupedRoomTypes.sort((typeA, typeB) =>
    (typeA.room_type || '').toLowerCase().localeCompare((typeB.room_type || '').toLowerCase()),
  );
}

function deduplicateExtras(extras: ExtraConfig[]): ExtraConfig[] {
  const seen = new Map<string, ExtraConfig>();
  return extras.filter((extra) => {
    const identifier = extra.code || extra.id || extra.name;
    if (!identifier || seen.has(identifier)) {
      return false;
    }
    seen.set(identifier, extra);
    return true;
  });
}

function formatMinPrice(roomtypes: GroupedRoomType[]): string {
  const minPrice =
    roomtypes.length > 0
      ? Math.min(...roomtypes.map((roomType) => roomType.price_per_person || 0))
      : 0;

  return new Intl.NumberFormat('nl-NL', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(minPrice);
}

async function loadOrganizationData(organizationId: string): Promise<OrganizationData | null> {
  const supabase = getSupabaseAdmin();
  // Note: organizations has no website column; selecting one errors the whole
  // query and silently dropped the org name/phone/email on this page.
  const { data } = await supabase
    .from('organizations')
    .select('company_name, email, phone')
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
    .select('id, trip_id')
    .in('trip_id', tripIds);
  const accommodationList = (accommodations as { id: string; trip_id: string }[] | null) ?? [];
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
      'branding_background_color, branding_header_background_color, branding_logo_url, branding_secondary_color, branding_header_image_url, branding_text_color, branding_button_color, modal_config, longinfo_default, welcome_text, faq_default, persons_config, deposit_enabled_default, deposit_percentage_default, roomtypes_config, default_room_config, extras_config, payment_providers_default',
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
  const { data } = await supabase
    .from('trip_accommodations')
    .select('id, city, hotel_name, check_in_date, check_out_date')
    .eq('trip_id', tripId);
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
      .select('*')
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

const DEFAULT_BRANDING_VALUES: BrandingValues = {
  backgroundColor: '#f3f4f6',
  headerBackgroundColor: '#000000',
  secondaryColor: '#1a1a1a',
  textColor: '#000000',
  buttonColor: null,
  logoUrl: null,
  headerImageUrl: null,
};

function resolveBrandingValues(orgSettings: OrgSettings | null): BrandingValues {
  if (!orgSettings) {
    return DEFAULT_BRANDING_VALUES;
  }
  return {
    backgroundColor: orgSettings.branding_background_color ?? '#f3f4f6',
    headerBackgroundColor: orgSettings.branding_header_background_color ?? '#000000',
    secondaryColor: orgSettings.branding_secondary_color ?? '#1a1a1a',
    textColor: orgSettings.branding_text_color ?? '#000000',
    buttonColor: orgSettings.branding_button_color ?? null,
    logoUrl: orgSettings.branding_logo_url ?? null,
    headerImageUrl: orgSettings.branding_header_image_url ?? null,
  };
}

function resolveTripOrOrgValue<T>(
  tripValue: T | undefined | null,
  orgValue: T | undefined | null,
  fallback: T,
): T {
  return tripValue ?? orgValue ?? fallback;
}

function resolveBookingContentConfig(
  tripSettings: TripSettings | null,
  orgSettings: OrgSettings | null,
) {
  return {
    modalConfig: resolveTripOrOrgValue<ModalConfig>(
      tripSettings?.modal_config_override as ModalConfig | null,
      orgSettings?.modal_config as ModalConfig | null,
      {},
    ),
    longInfo: resolveTripOrOrgValue(
      tripSettings?.longinfo_override,
      orgSettings?.longinfo_default,
      null,
    ),
    faq: resolveTripOrOrgValue(tripSettings?.faq, orgSettings?.faq_default, null),
    personTypes: resolvePersonTypes(
      tripSettings?.persons_config_override,
      orgSettings?.persons_config,
    ),
  };
}

// Card #307: an organization on Mollie only offers the methods Mollie has
// activated; filterMethodsForProcessor switches the others off.
function resolveOfferedPaymentProviders(
  tripSettings: TripSettings | null,
  orgSettings: OrgSettings | null,
  processorSettings: ProcessorMethodSettings | null,
): PaymentProviders {
  const configured = resolveTripOrOrgValue<PaymentProviders>(
    tripSettings?.payment_providers as PaymentProviders,
    orgSettings?.payment_providers_default as PaymentProviders,
    {} as PaymentProviders,
  );
  return filterMethodsForProcessor(configured, processorSettings) ?? configured;
}

function resolveBookingPaymentConfig(
  tripSettings: TripSettings | null,
  orgSettings: OrgSettings | null,
  processorSettings: ProcessorMethodSettings | null,
) {
  return {
    depositEnabled: resolveTripOrOrgValue(
      tripSettings?.deposit_enabled,
      orgSettings?.deposit_enabled_default,
      false,
    ),
    depositPercentage: resolveTripOrOrgValue(
      tripSettings?.deposit_percentage,
      orgSettings?.deposit_percentage_default,
      null,
    ),
    paymentProviders: resolveOfferedPaymentProviders(tripSettings, orgSettings, processorSettings),
    isSoldOut: tripSettings?.is_sold_out ?? false,
  };
}

function resolveBookingConfigValues(
  tripSettings: TripSettings | null,
  orgSettings: OrgSettings | null,
  processorSettings: ProcessorMethodSettings | null,
): BookingConfigValues {
  return {
    ...resolveBookingContentConfig(tripSettings, orgSettings),
    ...resolveBookingPaymentConfig(tripSettings, orgSettings, processorSettings),
  };
}

function resolveExtrasConfig(
  tripSettings: TripSettings | null,
  orgSettings: OrgSettings | null,
): ExtraConfig[] {
  const rawExtras = tripSettings?.extras_config_override ?? orgSettings?.extras_config ?? [];
  if (!Array.isArray(rawExtras)) {
    return [];
  }
  return deduplicateExtras(rawExtras as ExtraConfig[]);
}

function computeTripDateInfo(trip: TripRecord) {
  return {
    formattedStartDate: formatDutchDate(trip.start_date),
    formattedEndDate: formatDutchDate(trip.end_date),
    durationDays: calculateDurationDays(trip.start_date, trip.end_date),
  };
}

function computePriceInfo(roomtypes: GroupedRoomType[]) {
  const minPrice =
    roomtypes.length > 0 ? Math.min(...roomtypes.map((rt) => rt.price_per_person || 0)) : 0;
  return { minPrice, formattedPrice: formatMinPrice(roomtypes) };
}

function buildBookingViewProps(params: {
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
    ...computeTripDateInfo(trip),
    ...computePriceInfo(roomtypes),
    headerImageUrl: branding.headerImageUrl,
    secondaryColor: branding.secondaryColor,
    textColor: branding.textColor,
    backgroundColor: branding.backgroundColor,
    buttonColor: branding.buttonColor,
    headerBackgroundColor: branding.headerBackgroundColor,
    modalConfig: bookingConfig.modalConfig,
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
  const accommodationIds = accommodations.map((acc) => acc.id);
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
    },
    siblingTrips: params.siblingTrips,
    orgSlug: params.orgSlug,
    tripSlug: bookingViewProps.tripSlug,
  };
}

function buildViewPropsFromBookingData(params: {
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
    trip: params.trip,
    organization: params.organization,
    tripSlug: params.tripSlug,
    branding: params.branding,
    bookingConfig: params.bookingConfig,
    roomtypes: bookingData.roomtypes,
    extrasConfig: params.extrasConfig,
    accommodations: bookingData.accommodations,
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
  templateOverride?: string;
}): Promise<React.ReactElement | null> {
  // The ?checkout_template= query parameter previews a registered template
  // without changing the organization's stored setting (styling only — the
  // rendered data and booking flow are identical).
  const CustomTemplate = resolveCustomTemplate(
    params.templateOverride ?? (await fetchCheckoutTemplate(params.organization.id)),
  );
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

function resolveWelcomeText(orgSettings: OrgSettings | null): string | null {
  return orgSettings?.welcome_text ?? null;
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
  if (!organization) {
    return {};
  }

  const [organizationData, trip, faviconUrl] = await Promise.all([
    fetchOrganizationData(organization.id),
    findTripBySlug(tripSlug, organization.id),
    fetchOrgFavicon(organization.id),
  ]);

  // A trip whose booking is switched off or that has departed shows the closed page
  // (card #563); like the not-found page, its tab is titled with the company alone.
  const tripSettings = trip ? await fetchTripSettings(trip.id) : null;
  const isBookable = isBookingPageOpen(tripSettings, trip?.start_date);

  const title = buildBookingPageTitle(
    isBookable ? trip?.trip_name : null,
    organizationData?.company_name,
  );
  // The org's own favicon applies to every page of a known org, including its
  // not-found page (unknown trip or booking switched off).
  return { ...(title ? { title } : {}), ...orgFaviconMetadata(faviconUrl) };
}

// Card #563: a departed trip, or one whose booking the organizer switched off,
// shows the org-branded closed page (HTTP 200) instead of the form or the 404.
function renderClosedPage(input: {
  trip: TripRecord;
  organizationName: string;
  organizationData: OrganizationData | null;
  orgSettings: OrgSettings | null;
}): React.ReactElement {
  const branding = resolveBrandingValues(input.orgSettings);
  return (
    <BookingClosed
      tripName={input.trip.trip_name}
      organization={{
        company_name: input.organizationName,
        email: input.organizationData?.email ?? null,
        phone: input.organizationData?.phone ?? null,
      }}
      branding={{
        branding_background_color: branding.backgroundColor,
        branding_header_background_color: branding.headerBackgroundColor,
        branding_logo_url: branding.logoUrl,
        branding_button_color: branding.buttonColor,
      }}
    />
  );
}

function renderPendingBookingNotice(
  notice: PendingBookingNoticeData | null,
): React.ReactElement | null {
  return notice ? <PendingBookingNotice {...notice} /> : null;
}

// eslint-disable-next-line max-lines-per-function -- sequential page orchestration
export default async function PublicBookingPage({ params, searchParams }: PageProps) {
  const { orgSlug, tripSlug } = await params;
  const templateOverride = (await searchParams)?.checkout_template;

  const organization = await findOrganizationBySlug(orgSlug);
  if (!organization) {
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

  if (!isBookingPageOpen(await fetchTripSettings(trip.id), trip.start_date)) {
    return renderClosedPage({ trip, organizationName, organizationData, orgSettings });
  }

  const { bookingData, branding, bookingConfig, extrasConfig, resolvedLongInfo } =
    await resolveBookingPageData(trip, organization, orgSettings);

  if (!bookingData) {
    notFound();
  }

  const bookingViewProps = buildViewPropsFromBookingData({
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
    templateOverride,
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
          <BookingWelcomeText text={resolveWelcomeText(orgSettings)} />
          {renderPendingBookingNotice(pendingBookingNotice)}
          {customCheckoutPage ?? defaultPageContent}
        </>
      }
    />
  );
}
