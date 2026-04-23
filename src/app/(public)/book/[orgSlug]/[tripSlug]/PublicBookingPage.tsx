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

function buildGroupedRoomType(
  roomTypeName: string,
  roomTypes: RoomTypeRecord[],
  config: RoomTypeConfig | undefined,
): GroupedRoomType {
  const masterRoomType = roomTypes[0];

  const pricePerPerson =
    roomTypes.find((roomType) => roomType.price_per_person != null)?.price_per_person ||
    masterRoomType.price_per_person ||
    0;

  return {
    id: masterRoomType.id,
    room_type: roomTypeName,
    price_per_person: pricePerPerson,
    is_bookable: true,
    description_1: config?.text_field_1 || config?.description_1 || null,
    description_2: config?.text_field_2 || config?.description_2 || null,
    description_3: config?.text_field_3 || config?.description_3 || null,
    image_url: config?.image_url || null,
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

export default async function PublicBookingPage({ params }: PageProps) {
  const { orgSlug, tripSlug } = await params;
  const supabase = getSupabaseAdmin();

  const organisation = await findOrganisationBySlug(orgSlug);
  if (!organisation) {
    return <BookingNotFound organisation={DEFAULT_ORG_INFO} branding={DEFAULT_BRANDING} />;
  }

  const { data: organisationData } = await supabase
    .from('organisaties')
    .select('bedrijfsnaam, website, email, telefoon')
    .eq('id', organisation.id)
    .single();

  const organisationName = organisationData?.bedrijfsnaam || '';

  const { data: orgSettings } = await supabase
    .from('organization_booking_settings')
    .select(
      'branding_background_color, branding_header_background_color, branding_logo_url, branding_secondary_color, branding_header_image_url, branding_text_color, branding_button_color, modal_config, longinfo_default, faq_default, persons_config, deposit_enabled_default, deposit_percentage_default, roomtypes_config, default_room_config, extras_config, payment_providers_default',
    )
    .eq('organisatie_id', organisation.id)
    .maybeSingle();

  const orgBranding = {
    branding_background_color: orgSettings?.branding_background_color,
    branding_header_background_color: orgSettings?.branding_header_background_color,
    branding_logo_url: orgSettings?.branding_logo_url,
    branding_button_color: orgSettings?.branding_button_color,
  };

  const orgInfo = {
    bedrijfsnaam: organisationName,
    website: organisationData?.website || null,
  };

  const trip = await findTripBySlug(tripSlug, organisation.id);
  if (!trip) {
    return <BookingNotFound organisation={orgInfo} branding={orgBranding} />;
  }

  const { data: tripSettings } = await supabase
    .from('trip_booking_settings')
    .select(
      'modal_config_override, longinfo_override, faq, persons_config_override, deposit_enabled, deposit_percentage, roomtypes_config_override, extras_config_override, payment_providers, enable_booking_url, trip_is_bookable, is_sold_out',
    )
    .eq('trip_id', trip.id)
    .maybeSingle();

  const isBookable = tripSettings?.enable_booking_url && tripSettings?.trip_is_bookable;
  if (!isBookable) {
    return <BookingNotFound organisation={orgInfo} branding={orgBranding} />;
  }

  const backgroundColor = orgSettings?.branding_background_color || '#f3f4f6';
  const headerBackgroundColor = orgSettings?.branding_header_background_color || '#000000';
  const logoUrl = orgSettings?.branding_logo_url || null;
  const secondaryColor = orgSettings?.branding_secondary_color || '#1a1a1a';
  const headerImageUrl = orgSettings?.branding_header_image_url || null;
  const textColor = orgSettings?.branding_text_color || '#000000';
  const buttonColor = orgSettings?.branding_button_color || null;
  const modalConfig = tripSettings?.modal_config_override || orgSettings?.modal_config || null;
  const longInfo = tripSettings?.longinfo_override || orgSettings?.longinfo_default || null;
  const faq = tripSettings?.faq || orgSettings?.faq_default || null;
  const personsConfig =
    tripSettings?.persons_config_override || orgSettings?.persons_config || null;
  const depositEnabled =
    tripSettings?.deposit_enabled ?? orgSettings?.deposit_enabled_default ?? false;
  const depositPercentage =
    tripSettings?.deposit_percentage ?? orgSettings?.deposit_percentage_default ?? null;
  const paymentProviders =
    tripSettings?.payment_providers ?? orgSettings?.payment_providers_default ?? {};
  const isSoldOut = tripSettings?.is_sold_out || false;

  const { data: accommodations } = await supabase
    .from('trip_accommodations')
    .select('id, city, hotel_name, check_in_date, check_out_date')
    .eq('trip_id', trip.id);

  const accommodationIds = (accommodations || []).map(
    (accommodation: AccommodationRecord) => accommodation.id,
  );

  let roomtypes: GroupedRoomType[] = [];
  if (accommodationIds.length > 0) {
    const { data: roomTypesData } = await supabase
      .from('room_type_counts')
      .select('*')
      .in('accommodation_id', accommodationIds)
      .gt('price_per_person', 0)
      .eq('is_bookable', true);

    roomtypes = groupRoomTypes({
      roomTypesData: roomTypesData as RoomTypeRecord[] | null,
      tripRoomtypesConfig: tripSettings?.roomtypes_config_override || null,
      orgRoomtypesConfig: orgSettings?.roomtypes_config || null,
      defaultRoomConfig: orgSettings?.default_room_config || null,
    });
  }

  let extrasConfig = tripSettings?.extras_config_override || orgSettings?.extras_config || [];
  if (Array.isArray(extrasConfig)) {
    extrasConfig = deduplicateExtras(extrasConfig as ExtraConfig[]);
  }

  const [flightsResult, transportResult, activitiesResult] = await Promise.all([
    supabase
      .from('trip_flights')
      .select('*')
      .eq('trip_id', trip.id)
      .order('flight_type', { ascending: true })
      .order('leg_order', { ascending: true }),
    supabase
      .from('trip_transport')
      .select('*')
      .eq('trip_id', trip.id)
      .order('transport_date', { ascending: true })
      .order('transport_time', { ascending: true }),
    supabase
      .from('activiteiten')
      .select('*')
      .eq('reis_id', trip.id)
      .order('datum', { ascending: true }),
  ]);

  const flights = flightsResult.data || [];
  const transport = transportResult.data || [];
  const activities = activitiesResult.data || [];

  const resolvedLongInfo = longInfo
    ? resolveTripTemplate({ template: longInfo, trip, accommodations: accommodations || [], flights, extras: [] })
    : null;

  const formattedPrice = formatMinPrice(roomtypes);
  const minPrice =
    roomtypes.length > 0
      ? Math.min(...roomtypes.map((roomType) => roomType.price_per_person || 0))
      : 0;
  const formattedStartDate = formatDutchDate(trip.startdatum);
  const formattedEndDate = formatDutchDate(trip.einddatum);
  const durationDays = calculateDurationDays(trip.startdatum, trip.einddatum);

  const bookingViewProps = {
    trip,
    formattedStartDate,
    formattedEndDate,
    durationDays,
    headerImageUrl,
    secondaryColor,
    textColor,
    backgroundColor,
    buttonColor,
    headerBackgroundColor,
    minPrice,
    formattedPrice,
    modalConfig,
    longInfo: resolvedLongInfo,
    faq,
    flights,
    accommodations: accommodations || [],
    transport,
    activities,
    personsConfig,
    depositEnabled,
    depositPercentage,
    paymentProviders,
    roomtypes,
    extras: extrasConfig,
    tripId: trip.id,
    organisationId: organisation.id,
    isSoldOut,
  };

  return (
    <div className={roboto.className}>
      <PublicPageLayout
        settings={{
          branding_primary_color: buttonColor,
          branding_header_background_color: headerBackgroundColor,
          branding_background_color: backgroundColor,
          branding_logo_url: logoUrl,
        }}
        organisation={{
          bedrijfsnaam: organisationName,
          email: organisationData?.email || null,
          telefoon: organisationData?.telefoon || null,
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
