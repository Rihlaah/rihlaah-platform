import { Roboto } from 'next/font/google';

import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';
import { resolveTripTemplate } from '@/lib/utils/template-utils';
import DesktopBookingView from '@/components/booking/DesktopBookingView';
import MobileBookingView from '@/components/booking/MobileBookingView';
import BookingNotFound from '@/components/public/BookingNotFound';
import PublicPageLayout from '@/components/public/PublicPageLayout';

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

interface OrganisationRecord {
  id: string;
}

interface TripRecord {
  id: string;
  reisnaam: string;
  reiscode: string;
  startdatum: string;
  einddatum: string;
  beschrijving: string;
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
}

interface GroupedRoomType {
  id: string;
  room_type: string;
  price_per_person: number;
  is_bookable: boolean;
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

interface OrganisationData {
  bedrijfsnaam: string | null;
  website: string | null;
  email: string | null;
  telefoon: string | null;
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
  personsConfig: unknown;
  depositEnabled: boolean;
  depositPercentage: number | null;
  paymentProviders: PaymentProviders;
  isSoldOut: boolean;
}

const TRIP_SELECT_FIELDS = 'id, reisnaam, reiscode, startdatum, einddatum, beschrijving';

async function findOrganisationBySlug(orgSlug: string): Promise<OrganisationRecord | null> {
  const supabase = getSupabaseAdmin();

  const { data: orgBySlug, error: slugError } = await supabase
    .from('organisaties')
    .select('id')
    .eq('slug', orgSlug)
    .eq('status', 'actief')
    .maybeSingle();

  if (orgBySlug && !slugError) {
    return orgBySlug;
  }

  const { data: orgByName, error: nameError } = await supabase
    .from('organisaties')
    .select('id')
    .ilike('bedrijfsnaam', orgSlug)
    .eq('status', 'actief')
    .maybeSingle();

  return orgByName && !nameError ? orgByName : null;
}

async function findTripBySlug(
  tripSlug: string,
  organisationId: string,
): Promise<TripRecord | null> {
  const supabase = getSupabaseAdmin();

  const { data: tripBySlug, error: slugError } = await supabase
    .from('trips')
    .select(TRIP_SELECT_FIELDS)
    .eq('slug', tripSlug)
    .eq('organisatie_id', organisationId)
    .maybeSingle();

  if (tripBySlug && !slugError) {
    return tripBySlug as TripRecord;
  }

  const { data: tripByCode, error: codeError } = await supabase
    .from('trips')
    .select(TRIP_SELECT_FIELDS)
    .eq('reiscode', tripSlug)
    .eq('organisatie_id', organisationId)
    .maybeSingle();

  if (tripByCode && !codeError) {
    return tripByCode as TripRecord;
  }

  const { data: tripByName, error: nameError } = await supabase
    .from('trips')
    .select(TRIP_SELECT_FIELDS)
    .ilike('reisnaam', `%${tripSlug}%`)
    .eq('organisatie_id', organisationId)
    .maybeSingle();

  return tripByName && !nameError ? (tripByName as TripRecord) : null;
}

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

function calculateDurationDays(startdatum: string, einddatum: string): number {
  const startDate = new Date(startdatum);
  const endDate = new Date(einddatum);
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

function resolveDescription(
  primaryField: string | null | undefined,
  fallbackField: string | null | undefined,
): string | null {
  return primaryField ?? fallbackField ?? null;
}

function resolveImageUrl(config: RoomTypeConfig | undefined): string | null {
  return config?.image_url ?? null;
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
    description_1: resolveDescription(config?.text_field_1, config?.description_1),
    description_2: resolveDescription(config?.text_field_2, config?.description_2),
    description_3: resolveDescription(config?.text_field_3, config?.description_3),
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

async function fetchOrganisationData(organisationId: string): Promise<OrganisationData | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('organisaties')
    .select('bedrijfsnaam, website, email, telefoon')
    .eq('id', organisationId)
    .single();
  return data as OrganisationData | null;
}

async function fetchOrgSettings(organisationId: string): Promise<OrgSettings | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('organization_booking_settings')
    .select(
      'branding_background_color, branding_header_background_color, branding_logo_url, branding_secondary_color, branding_header_image_url, branding_text_color, branding_button_color, modal_config, longinfo_default, faq_default, persons_config, deposit_enabled_default, deposit_percentage_default, roomtypes_config, default_room_config, extras_config, payment_providers_default',
    )
    .eq('organisatie_id', organisationId)
    .maybeSingle();
  return data as OrgSettings | null;
}

async function fetchTripSettings(tripId: string): Promise<TripSettings | null> {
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
      .from('activiteiten')
      .select('*')
      .eq('reis_id', tripId)
      .order('datum', { ascending: true }),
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
    modalConfig: resolveTripOrOrgValue<ModalConfig | null>(
      tripSettings?.modal_config_override as ModalConfig | null,
      orgSettings?.modal_config as ModalConfig | null,
      null,
    ) as ModalConfig,
    longInfo: resolveTripOrOrgValue(
      tripSettings?.longinfo_override,
      orgSettings?.longinfo_default,
      null,
    ),
    faq: resolveTripOrOrgValue(tripSettings?.faq, orgSettings?.faq_default, null),
    personsConfig: resolveTripOrOrgValue(
      tripSettings?.persons_config_override,
      orgSettings?.persons_config,
      null,
    ),
  };
}

function resolveBookingPaymentConfig(
  tripSettings: TripSettings | null,
  orgSettings: OrgSettings | null,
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
    paymentProviders: resolveTripOrOrgValue<PaymentProviders>(
      tripSettings?.payment_providers as PaymentProviders,
      orgSettings?.payment_providers_default as PaymentProviders,
      {} as PaymentProviders,
    ),
    isSoldOut: tripSettings?.is_sold_out ?? false,
  };
}

function resolveBookingConfigValues(
  tripSettings: TripSettings | null,
  orgSettings: OrgSettings | null,
): BookingConfigValues {
  return {
    ...resolveBookingContentConfig(tripSettings, orgSettings),
    ...resolveBookingPaymentConfig(tripSettings, orgSettings),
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
    formattedStartDate: formatDutchDate(trip.startdatum),
    formattedEndDate: formatDutchDate(trip.einddatum),
    durationDays: calculateDurationDays(trip.startdatum, trip.einddatum),
  };
}

function computePriceInfo(roomtypes: GroupedRoomType[]) {
  const minPrice =
    roomtypes.length > 0 ? Math.min(...roomtypes.map((rt) => rt.price_per_person || 0)) : 0;
  return { minPrice, formattedPrice: formatMinPrice(roomtypes) };
}

function buildBookingViewProps(params: {
  trip: TripRecord;
  organisation: OrganisationRecord;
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
  const { trip, organisation, branding, bookingConfig, roomtypes, extrasConfig } = params;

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
    personsConfig: bookingConfig.personsConfig,
    depositEnabled: bookingConfig.depositEnabled,
    depositPercentage: bookingConfig.depositPercentage,
    paymentProviders: bookingConfig.paymentProviders,
    roomtypes,
    extras: extrasConfig,
    tripId: trip.id,
    organisationId: organisation.id,
    isSoldOut: bookingConfig.isSoldOut,
  };
}

function buildOrgContext(
  organisationData: OrganisationData | null,
  orgSettings: OrgSettings | null,
) {
  const organisationName = organisationData?.bedrijfsnaam ?? '';
  const orgBranding = {
    branding_background_color: orgSettings?.branding_background_color,
    branding_header_background_color: orgSettings?.branding_header_background_color,
    branding_logo_url: orgSettings?.branding_logo_url,
    branding_button_color: orgSettings?.branding_button_color,
  };
  const orgInfo = {
    bedrijfsnaam: organisationName,
    website: organisationData?.website ?? null,
  };
  return { organisationName, orgBranding, orgInfo };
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

function BookingPageLayout({
  branding,
  organisationName,
  organisationData,
  bookingViewProps,
}: {
  branding: BrandingValues;
  organisationName: string;
  organisationData: OrganisationData | null;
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
        organisation={{
          bedrijfsnaam: organisationName,
          email: organisationData?.email ?? null,
          telefoon: organisationData?.telefoon ?? null,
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

async function resolveBookingPageData(
  trip: NonNullable<Awaited<ReturnType<typeof findTripBySlug>>>,
  organisation: NonNullable<Awaited<ReturnType<typeof findOrganisationBySlug>>>,
  orgSettings: Awaited<ReturnType<typeof fetchOrgSettings>>,
) {
  const tripSettings = await fetchTripSettings(trip.id);
  const bookingData = tripSettings ? await fetchBookingData(trip, tripSettings, orgSettings) : null;
  const branding = resolveBrandingValues(orgSettings);
  const bookingConfig = resolveBookingConfigValues(tripSettings, orgSettings);
  const extrasConfig = resolveExtrasConfig(tripSettings, orgSettings);
  const resolvedLongInfo = resolveLongInfo({
    longInfo: bookingConfig.longInfo,
    trip,
    accommodations: bookingData?.accommodations ?? [],
    flights: bookingData?.flights ?? [],
  });
  return { tripSettings, bookingData, branding, bookingConfig, extrasConfig, resolvedLongInfo };
}

export default async function PublicBookingPage({ params }: PageProps) {
  const { orgSlug, tripSlug } = await params;

  const organisation = await findOrganisationBySlug(orgSlug);
  if (!organisation) {
    return <BookingNotFound organisation={DEFAULT_ORG_INFO} branding={DEFAULT_BRANDING} />;
  }

  const [organisationData, orgSettings] = await Promise.all([
    fetchOrganisationData(organisation.id),
    fetchOrgSettings(organisation.id),
  ]);

  const { organisationName, orgBranding, orgInfo } = buildOrgContext(organisationData, orgSettings);

  const trip = await findTripBySlug(tripSlug, organisation.id);
  if (!trip) {
    return <BookingNotFound organisation={orgInfo} branding={orgBranding} />;
  }

  const { tripSettings, bookingData, branding, bookingConfig, extrasConfig, resolvedLongInfo } =
    await resolveBookingPageData(trip, organisation, orgSettings);

  if (!tripSettings?.enable_booking_url || !tripSettings?.trip_is_bookable || !bookingData) {
    return <BookingNotFound organisation={orgInfo} branding={orgBranding} />;
  }

  const bookingViewProps = buildBookingViewProps({
    trip,
    organisation,
    branding,
    bookingConfig,
    roomtypes: bookingData.roomtypes,
    extrasConfig,
    accommodations: bookingData.accommodations,
    flights: bookingData.flights,
    transport: bookingData.transport,
    activities: bookingData.activities,
    resolvedLongInfo,
  });

  return (
    <BookingPageLayout
      branding={branding}
      organisationName={organisationName}
      organisationData={organisationData}
      bookingViewProps={bookingViewProps}
    />
  );
}
