import { Roboto } from 'next/font/google';

import { createClient } from '@supabase/supabase-js';

import DesktopBookingView from '@/components/booking/DesktopBookingView';
import MobileBookingView from '@/components/booking/MobileBookingView';
import BookingNotFound from '@/components/public/BookingNotFound';
import PublicPageLayout from '@/components/public/PublicPageLayout';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';
import { resolveTripTemplate } from '@/lib/utils/template-utils';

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

export default async function PublicBookingPage({ params }: PageProps) {
  const { orgSlug, tripSlug } = await params;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error('Supabase configuration missing');
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // 1. Get organisation by slug
  let organisation: any = null;

  const { data: orgBySlug, error: slugError } = await supabase
    .from('organisaties')
    .select('id')
    .eq('slug', orgSlug)
    .eq('status', 'actief')
    .maybeSingle();

  if (orgBySlug && !slugError) {
    organisation = orgBySlug;
  } else {
    // Fallback: try bedrijfsnaam
    const { data: orgByName, error: nameError } = await supabase
      .from('organisaties')
      .select('id')
      .ilike('bedrijfsnaam', orgSlug)
      .eq('status', 'actief')
      .maybeSingle();

    if (orgByName && !nameError) {
      organisation = orgByName;
    }
  }

  if (!organisation) {
    return <BookingNotFound organisation={DEFAULT_ORG_INFO} branding={DEFAULT_BRANDING} />;
  }

  // 2. Get trip by slug
  let trip: any = null;

  const { data: tripBySlug, error: tripSlugError } = await supabase
    .from('trips')
    .select('id, reisnaam, reiscode, startdatum, einddatum, beschrijving')
    .eq('slug', tripSlug)
    .eq('organisatie_id', organisation.id)
    .maybeSingle();

  if (tripBySlug && !tripSlugError) {
    trip = tripBySlug;
  } else {
    // Fallback: try reiscode
    const { data: tripByCode, error: codeError } = await supabase
      .from('trips')
      .select('id, reisnaam, reiscode, startdatum, einddatum, beschrijving')
      .eq('reiscode', tripSlug)
      .eq('organisatie_id', organisation.id)
      .maybeSingle();

    if (tripByCode && !codeError) {
      trip = tripByCode;
    } else {
      // Last resort: try reisnaam
      const { data: tripByName, error: nameError } = await supabase
        .from('trips')
        .select('id, reisnaam, reiscode, startdatum, einddatum, beschrijving')
        .ilike('reisnaam', `%${tripSlug}%`)
        .eq('organisatie_id', organisation.id)
        .maybeSingle();

      if (tripByName && !nameError) {
        trip = tripByName;
      }
    }
  }

  // 3. Get organization booking settings
  const { data: orgSettings } = await supabase
    .from('organization_booking_settings')
    .select(
      'branding_background_color, branding_header_background_color, branding_logo_url, branding_secondary_color, branding_header_image_url, branding_text_color, branding_button_color, modal_config, longinfo_default, faq_default, persons_config, deposit_enabled_default, deposit_percentage_default, roomtypes_config, default_room_config, extras_config, payment_providers_default',
    )
    .eq('organisatie_id', organisation.id)
    .maybeSingle();

  // Get organisation name, website, email, and telefoon for footer and BookingNotFound
  const { data: organisationData } = await supabase
    .from('organisaties')
    .select('bedrijfsnaam, website, email, telefoon')
    .eq('id', organisation.id)
    .single();

  const organisationName = organisationData?.bedrijfsnaam || '';

  if (!trip) {
    return (
      <BookingNotFound
        organisation={{
          bedrijfsnaam: organisationName,
          website: organisationData?.website || null,
        }}
        branding={{
          branding_background_color: orgSettings?.branding_background_color,
          branding_header_background_color: orgSettings?.branding_header_background_color,
          branding_logo_url: orgSettings?.branding_logo_url,
          branding_button_color: orgSettings?.branding_button_color,
        }}
      />
    );
  }

  // 4. Get trip booking settings (for modal_config_override, longinfo_override, faq, persons_config_override, deposit settings, roomtypes, extras, payment_providers, enable_booking_url, trip_is_bookable, is_sold_out)
  const { data: tripSettings } = await supabase
    .from('trip_booking_settings')
    .select(
      'modal_config_override, longinfo_override, faq, persons_config_override, deposit_enabled, deposit_percentage, roomtypes_config_override, extras_config_override, payment_providers, enable_booking_url, trip_is_bookable, is_sold_out',
    )
    .eq('trip_id', trip.id)
    .maybeSingle();

  const backgroundColor = orgSettings?.branding_background_color || '#f3f4f6';
  const headerBackgroundColor = orgSettings?.branding_header_background_color || '#000000';
  const logoUrl = orgSettings?.branding_logo_url || null;
  const secondaryColor = orgSettings?.branding_secondary_color || '#1a1a1a';
  const headerImageUrl = orgSettings?.branding_header_image_url || null;
  const textColor = orgSettings?.branding_text_color || '#000000';
  const buttonColor = orgSettings?.branding_button_color || null;
  // Use trip override if available, otherwise fallback to organization default
  const modalConfig = tripSettings?.modal_config_override || orgSettings?.modal_config || null;
  // Merge longInfo: trip override OR org default
  const longInfo = tripSettings?.longinfo_override || orgSettings?.longinfo_default || null;
  // Merge faq: trip override OR org default
  const faq = tripSettings?.faq || orgSettings?.faq_default || null;
  // Merge personsConfig: trip override OR org default
  const personsConfig =
    tripSettings?.persons_config_override || orgSettings?.persons_config || null;
  // Merge deposit settings: trip override OR org default
  const depositEnabled =
    tripSettings?.deposit_enabled ?? orgSettings?.deposit_enabled_default ?? false;
  const depositPercentage =
    tripSettings?.deposit_percentage ?? orgSettings?.deposit_percentage_default ?? null;
  // Merge payment providers: trip override OR org default OR empty object
  const paymentProviders =
    tripSettings?.payment_providers ?? orgSettings?.payment_providers_default ?? {};

  // Check if trip is bookable
  const isBookable = tripSettings?.enable_booking_url && tripSettings?.trip_is_bookable;

  // Get sold out status from trip booking settings
  const isSoldOut = tripSettings?.is_sold_out || false;

  // If trip is not bookable, show BookingNotFound component
  if (!isBookable) {
    return (
      <BookingNotFound
        organisation={{
          bedrijfsnaam: organisationName,
          website: organisationData?.website || null,
        }}
        branding={{
          branding_background_color: orgSettings?.branding_background_color,
          branding_header_background_color: orgSettings?.branding_header_background_color,
          branding_logo_url: orgSettings?.branding_logo_url,
          branding_button_color: orgSettings?.branding_button_color,
        }}
      />
    );
  }

  // Format dates
  function formatDate(dateString: string | null): string {
    if (!dateString) {return '';}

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

  const formattedStartDate = formatDate(trip.startdatum);
  const formattedEndDate = formatDate(trip.einddatum);

  // Calculate trip duration in days
  const startDate = new Date(trip.startdatum);
  const endDate = new Date(trip.einddatum);
  const diffTime = Math.abs(endDate.getTime() - startDate.getTime());
  const durationDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1; // +1 want inclusief startdag

  // Get roomtypes for price calculation and accommodations for timeline
  const { data: accommodations } = await supabase
    .from('trip_accommodations')
    .select('id, city, hotel_name, check_in_date, check_out_date')
    .eq('trip_id', trip.id);

  const accommodationIds = (accommodations || []).map((acc: any) => acc.id);
  let roomtypes: any[] = [];

  if (accommodationIds.length > 0) {
    const { data: roomTypesData } = await supabase
      .from('room_type_counts')
      .select('*')
      .in('accommodation_id', accommodationIds)
      .gt('price_per_person', 0) // Security: Alleen kamers met prijs > 0
      .eq('is_bookable', true); // Security: Alleen boekbare kamers

    // Merge roomtypes: trip override OR org default OR direct from DB
    const tripRoomtypesConfig = tripSettings?.roomtypes_config_override || null;
    const orgRoomtypesConfig = orgSettings?.roomtypes_config || null;
    const defaultRoomConfig = orgSettings?.default_room_config || null;

    // Group room types by room_type name (Master row approach)
    // If multiple rows have the same room_type name, we only show one row in the UI
    // This prevents duplicates when multiple accommodations have the same room types
    const roomTypeMap = new Map<string, any[]>();
    if (roomTypesData) {
      roomTypesData.forEach((rt: any) => {
        const key = rt.room_type || '';
        if (!roomTypeMap.has(key)) {
          roomTypeMap.set(key, []);
        }
        roomTypeMap.get(key)!.push(rt);
      });
    }

    // Create grouped room types (one per unique room_type name)
    const groupedRoomTypes: any[] = [];
    roomTypeMap.forEach((roomTypes, roomTypeName) => {
      // Use the first room type as the "master" row
      const masterRoomType = roomTypes[0];

      // Find matching config from trip override, org config, or default template
      const tripConfig = tripRoomtypesConfig?.find(
        (c: any) => c.name === roomTypeName || c.room_type === roomTypeName,
      );
      const orgConfig = orgRoomtypesConfig?.find(
        (c: any) => c.name === roomTypeName || c.room_type === roomTypeName,
      );
      const defaultConfig = defaultRoomConfig?.find(
        (c: any) => c.name === roomTypeName || c.room_type === roomTypeName,
      );

      const config = tripConfig || orgConfig || defaultConfig;

      // Use the first non-null price_per_person if available
      const pricePerPerson =
        roomTypes.find((rt: any) => rt.price_per_person != null)?.price_per_person ||
        masterRoomType.price_per_person ||
        0;

      // Use the first non-null is_bookable value (if any room of this type is bookable, show it)
      const isBookable = roomTypes.some((rt: any) => rt.is_bookable !== false) ? true : false;

      // Only include if bookable
      if (isBookable) {
        groupedRoomTypes.push({
          id: masterRoomType.id, // Use first ID for room selection
          room_type: roomTypeName,
          price_per_person: pricePerPerson,
          is_bookable: true,
          description_1: config?.text_field_1 || config?.description_1 || null,
          description_2: config?.text_field_2 || config?.description_2 || null,
          description_3: config?.text_field_3 || config?.description_3 || null,
          image_url: config?.image_url || null,
        });
      }
    });

    // Sort grouped room types by room_type name for consistent display
    groupedRoomTypes.sort((a, b) => {
      const typeA = (a.room_type || '').toLowerCase();
      const typeB = (b.room_type || '').toLowerCase();
      return typeA.localeCompare(typeB);
    });

    roomtypes = groupedRoomTypes;
  }

  // Merge extrasConfig: trip override OR org default
  let extrasConfig = tripSettings?.extras_config_override || orgSettings?.extras_config || [];

  // Remove duplicates from extrasConfig if it's an array
  if (Array.isArray(extrasConfig)) {
    const seen = new Map<string, any>();
    extrasConfig = extrasConfig.filter((extra: any) => {
      const identifier = extra.code || extra.id || extra.name;
      if (!identifier || seen.has(identifier)) {
        return false;
      }
      seen.set(identifier, extra);
      return true;
    });
  }

  // Get flights, transport, and activities for timeline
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

  // Resolve template placeholders in longInfo
  const resolvedLongInfo = longInfo
    ? resolveTripTemplate({ template: longInfo, trip, accommodations: accommodations || [], flights })
    : null;

  // Zoek de goedkoopste kamer
  const minPrice =
    roomtypes.length > 0 ? Math.min(...roomtypes.map((r: any) => r.price_per_person || 0)) : 0;

  // Format price (bijv. 1.250,-)
  const formattedPrice = new Intl.NumberFormat('nl-NL', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(minPrice);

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
        {/* MOBIELE VIEW (Tot lg) */}
        <div className="block lg:hidden">
          <MobileBookingView
            trip={trip}
            formattedStartDate={formattedStartDate}
            formattedEndDate={formattedEndDate}
            durationDays={durationDays}
            headerImageUrl={headerImageUrl}
            secondaryColor={secondaryColor}
            textColor={textColor}
            backgroundColor={backgroundColor}
            buttonColor={buttonColor}
            headerBackgroundColor={headerBackgroundColor}
            minPrice={minPrice}
            formattedPrice={formattedPrice}
            modalConfig={modalConfig}
            longInfo={resolvedLongInfo}
            faq={faq}
            flights={flights}
            accommodations={accommodations || []}
            transport={transport}
            activities={activities}
            personsConfig={personsConfig}
            depositEnabled={depositEnabled}
            depositPercentage={depositPercentage}
            paymentProviders={paymentProviders}
            roomtypes={roomtypes}
            extras={extrasConfig}
            tripId={trip.id}
            organisationId={organisation.id}
            isSoldOut={isSoldOut}
          />
        </div>

        {/* DESKTOP VIEW (Vanaf lg) */}
        <div className="hidden lg:block">
          <DesktopBookingView
            trip={trip}
            formattedStartDate={formattedStartDate}
            formattedEndDate={formattedEndDate}
            durationDays={durationDays}
            headerImageUrl={headerImageUrl}
            secondaryColor={secondaryColor}
            textColor={textColor}
            backgroundColor={backgroundColor}
            buttonColor={buttonColor}
            headerBackgroundColor={headerBackgroundColor}
            minPrice={minPrice}
            formattedPrice={formattedPrice}
            modalConfig={modalConfig}
            longInfo={resolvedLongInfo}
            faq={faq}
            flights={flights}
            accommodations={accommodations || []}
            transport={transport}
            activities={activities}
            personsConfig={personsConfig}
            depositEnabled={depositEnabled}
            depositPercentage={depositPercentage}
            paymentProviders={paymentProviders}
            roomtypes={roomtypes}
            extras={extrasConfig}
            tripId={trip.id}
            organisationId={organisation.id}
            isSoldOut={isSoldOut}
          />
        </div>
      </PublicPageLayout>
    </div>
  );
}
