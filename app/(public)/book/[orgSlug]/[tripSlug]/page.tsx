import Image from 'next/image'
import { createClient } from '@supabase/supabase-js'
import { Roboto } from 'next/font/google'
import TabNavigation from './TabNavigation'
import { resolveTripTemplate } from '@/utils/template.utils'
import BookingNotFound from '@/components/public/BookingNotFound'
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/utils/public-page-defaults'

const roboto = Roboto({ 
  subsets: ['latin'], 
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
})

interface PageProps {
  params: Promise<{
    orgSlug: string
    tripSlug: string
  }>
}

export default async function PublicBookingPage({ params }: PageProps) {
  const { orgSlug, tripSlug } = await params

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  
  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error('Supabase configuration missing')
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  })

  // 1. Get organisation by slug
  let organisation: any = null
  
  const { data: orgBySlug, error: slugError } = await supabase
    .from('organisaties')
    .select('id')
    .eq('slug', orgSlug)
    .eq('status', 'actief')
    .maybeSingle()

  if (orgBySlug && !slugError) {
    organisation = orgBySlug
  } else {
    // Fallback: try bedrijfsnaam
    const { data: orgByName, error: nameError } = await supabase
      .from('organisaties')
      .select('id')
      .ilike('bedrijfsnaam', orgSlug)
      .eq('status', 'actief')
      .maybeSingle()

    if (orgByName && !nameError) {
      organisation = orgByName
    }
  }

  if (!organisation) {
    return (
      <BookingNotFound 
        organisation={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
      />
    )
  }

  // 2. Get trip by slug
  let trip: any = null

  const { data: tripBySlug, error: tripSlugError } = await supabase
    .from('trips')
    .select('id, reisnaam, reiscode, startdatum, einddatum, beschrijving')
    .eq('slug', tripSlug)
    .eq('organisatie_id', organisation.id)
    .maybeSingle()

  if (tripBySlug && !tripSlugError) {
    trip = tripBySlug
  } else {
    // Fallback: try reiscode
    const { data: tripByCode, error: codeError } = await supabase
      .from('trips')
      .select('id, reisnaam, reiscode, startdatum, einddatum, beschrijving')
      .eq('reiscode', tripSlug)
      .eq('organisatie_id', organisation.id)
      .maybeSingle()

    if (tripByCode && !codeError) {
      trip = tripByCode
    } else {
      // Last resort: try reisnaam
      const { data: tripByName, error: nameError } = await supabase
        .from('trips')
        .select('id, reisnaam, reiscode, startdatum, einddatum, beschrijving')
        .ilike('reisnaam', `%${tripSlug}%`)
        .eq('organisatie_id', organisation.id)
        .maybeSingle()

      if (tripByName && !nameError) {
        trip = tripByName
      }
    }
  }

  // 3. Get organization booking settings
  const { data: orgSettings } = await supabase
    .from('organization_booking_settings')
    .select('branding_background_color, branding_header_background_color, branding_logo_url, branding_secondary_color, branding_header_image_url, branding_text_color, branding_button_color, modal_config, longinfo_default, faq_default, persons_config, deposit_enabled_default, deposit_percentage_default, roomtypes_config, default_room_config, extras_config, payment_providers_default')
    .eq('organisatie_id', organisation.id)
    .maybeSingle()

  // Get organisation name and website for footer and BookingNotFound
  const { data: organisationData } = await supabase
    .from('organisaties')
    .select('bedrijfsnaam, website')
    .eq('id', organisation.id)
    .single()

  const organisationName = organisationData?.bedrijfsnaam || ''

  if (!trip) {
    return (
      <BookingNotFound 
        organisation={{
          bedrijfsnaam: organisationName,
          website: organisationData?.website || null
        }}
        branding={{
          branding_background_color: orgSettings?.branding_background_color,
          branding_header_background_color: orgSettings?.branding_header_background_color,
          branding_logo_url: orgSettings?.branding_logo_url,
          branding_button_color: orgSettings?.branding_button_color
        }}
      />
    )
  }

  // 4. Get trip booking settings (for modal_config_override, longinfo_override, faq, persons_config_override, deposit settings, roomtypes, extras, payment_providers, enable_booking_url, trip_is_bookable)
  const { data: tripSettings } = await supabase
    .from('trip_booking_settings')
    .select('modal_config_override, longinfo_override, faq, persons_config_override, deposit_enabled, deposit_percentage, roomtypes_config_override, extras_config_override, payment_providers, enable_booking_url, trip_is_bookable')
    .eq('trip_id', trip.id)
    .maybeSingle()

  const backgroundColor = orgSettings?.branding_background_color || '#f3f4f6'
  const headerBackgroundColor = orgSettings?.branding_header_background_color || '#000000'
  const logoUrl = orgSettings?.branding_logo_url || null
  const secondaryColor = orgSettings?.branding_secondary_color || '#1a1a1a'
  const headerImageUrl = orgSettings?.branding_header_image_url || null
  const textColor = orgSettings?.branding_text_color || '#000000'
  const buttonColor = orgSettings?.branding_button_color || null
  // Use trip override if available, otherwise fallback to organization default
  const modalConfig = tripSettings?.modal_config_override || orgSettings?.modal_config || null
  // Merge longInfo: trip override OR org default
  const longInfo = tripSettings?.longinfo_override || orgSettings?.longinfo_default || null
  // Merge faq: trip override OR org default
  const faq = tripSettings?.faq || orgSettings?.faq_default || null
  // Merge personsConfig: trip override OR org default
  const personsConfig = tripSettings?.persons_config_override || orgSettings?.persons_config || null
  // Merge deposit settings: trip override OR org default
  const depositEnabled = tripSettings?.deposit_enabled ?? orgSettings?.deposit_enabled_default ?? false
  const depositPercentage = tripSettings?.deposit_percentage ?? orgSettings?.deposit_percentage_default ?? null
  // Merge payment providers: trip override OR org default OR empty object
  const paymentProviders = tripSettings?.payment_providers ?? orgSettings?.payment_providers_default ?? {}

  // Check if trip is bookable
  const isBookable = tripSettings?.enable_booking_url && tripSettings?.trip_is_bookable

  // If trip is not bookable, show BookingNotFound component
  if (!isBookable) {
    return (
      <BookingNotFound 
        organisation={{
          bedrijfsnaam: organisationName,
          website: organisationData?.website || null
        }}
        branding={{
          branding_background_color: orgSettings?.branding_background_color,
          branding_header_background_color: orgSettings?.branding_header_background_color,
          branding_logo_url: orgSettings?.branding_logo_url,
          branding_button_color: orgSettings?.branding_button_color
        }}
      />
    )
  }

  // Format dates
  function formatDate(dateString: string | null): string {
    if (!dateString) return ''
    
    try {
      const date = new Date(dateString)
      return date.toLocaleDateString('nl-NL', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
      })
    } catch {
      return dateString
    }
  }

  const formattedStartDate = formatDate(trip.startdatum)
  const formattedEndDate = formatDate(trip.einddatum)

  // Calculate trip duration in days
  const startDate = new Date(trip.startdatum)
  const endDate = new Date(trip.einddatum)
  const diffTime = Math.abs(endDate.getTime() - startDate.getTime())
  const durationDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1 // +1 want inclusief startdag

  // Get roomtypes for price calculation and accommodations for timeline
  const { data: accommodations } = await supabase
    .from('trip_accommodations')
    .select('id, city, hotel_name, check_in_date, check_out_date')
    .eq('trip_id', trip.id)

  const accommodationIds = (accommodations || []).map((acc: any) => acc.id)
  let roomtypes: any[] = []

  if (accommodationIds.length > 0) {
    const { data: roomTypesData } = await supabase
      .from('room_type_counts')
      .select('*')
      .in('accommodation_id', accommodationIds)

    // Merge roomtypes: trip override OR org default OR direct from DB
    const tripRoomtypesConfig = tripSettings?.roomtypes_config_override || null
    const orgRoomtypesConfig = orgSettings?.roomtypes_config || null
    const defaultRoomConfig = orgSettings?.default_room_config || null

    // Group room types by room_type name (Master row approach)
    // If multiple rows have the same room_type name, we only show one row in the UI
    // This prevents duplicates when multiple accommodations have the same room types
    const roomTypeMap = new Map<string, any[]>()
    if (roomTypesData) {
      roomTypesData.forEach((rt: any) => {
        const key = rt.room_type || ''
        if (!roomTypeMap.has(key)) {
          roomTypeMap.set(key, [])
        }
        roomTypeMap.get(key)!.push(rt)
      })
    }

    // Create grouped room types (one per unique room_type name)
    const groupedRoomTypes: any[] = []
    roomTypeMap.forEach((roomTypes, roomTypeName) => {
      // Use the first room type as the "master" row
      const masterRoomType = roomTypes[0]
      
      // Find matching config from trip override, org config, or default template
      const tripConfig = tripRoomtypesConfig?.find((c: any) => c.name === roomTypeName || c.room_type === roomTypeName)
      const orgConfig = orgRoomtypesConfig?.find((c: any) => c.name === roomTypeName || c.room_type === roomTypeName)
      const defaultConfig = defaultRoomConfig?.find((c: any) => c.name === roomTypeName || c.room_type === roomTypeName)
      
      const config = tripConfig || orgConfig || defaultConfig

      // Use the first non-null price_per_person if available
      const pricePerPerson = roomTypes.find((rt: any) => rt.price_per_person != null)?.price_per_person || masterRoomType.price_per_person || 0

      // Use the first non-null is_bookable value (if any room of this type is bookable, show it)
      const isBookable = roomTypes.some((rt: any) => rt.is_bookable !== false) ? true : false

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
        })
      }
    })

    // Sort grouped room types by room_type name for consistent display
    groupedRoomTypes.sort((a, b) => {
      const typeA = (a.room_type || '').toLowerCase()
      const typeB = (b.room_type || '').toLowerCase()
      return typeA.localeCompare(typeB)
    })

    roomtypes = groupedRoomTypes
  }

  // Merge extrasConfig: trip override OR org default
  let extrasConfig = tripSettings?.extras_config_override || orgSettings?.extras_config || []
  
  // Remove duplicates from extrasConfig if it's an array
  if (Array.isArray(extrasConfig)) {
    const seen = new Map<string, any>()
    extrasConfig = extrasConfig.filter((extra: any) => {
      const identifier = extra.code || extra.id || extra.name
      if (!identifier || seen.has(identifier)) {
        return false
      }
      seen.set(identifier, extra)
      return true
    })
  }

  // Get flights, transport, and activities for timeline
  const [flightsResult, transportResult, activitiesResult] = await Promise.all([
    supabase
      .from('trip_flights')
      .select('*')
      .eq('trip_id', trip.id)
      .order('departure_time', { ascending: true }),
    supabase
      .from('trip_transport')
      .select('*')
      .eq('trip_id', trip.id)
      .order('transport_date', { ascending: true }),
    supabase
      .from('activiteiten')
      .select('*')
      .eq('reis_id', trip.id)
      .order('datum', { ascending: true }),
  ])

  const flights = flightsResult.data || []
  const transport = transportResult.data || []
  const activities = activitiesResult.data || []

  // Resolve template placeholders in longInfo
  const resolvedLongInfo = longInfo 
    ? resolveTripTemplate(longInfo, trip, accommodations || [], flights, [])
    : null

  // Zoek de goedkoopste kamer
  const minPrice = roomtypes.length > 0 
    ? Math.min(...roomtypes.map((r: any) => r.price_per_person || 0)) 
    : 0

  // Format price (bijv. 1.250,-)
  const formattedPrice = new Intl.NumberFormat('nl-NL', { 
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(minPrice)

  return (
    <div 
      className={`min-h-screen flex flex-col w-full ${roboto.className}`}
      style={{ backgroundColor }}
    >
      {/* 1. HEADER */}
      <header className="relative w-full z-0">
        {/* 1. Main Header Area - Nu VEEL hoger */}
        <div 
          className="w-full h-[600px] flex items-start justify-start pl-8 pt-12 md:pl-20 md:pt-16"
          style={{ backgroundColor: headerBackgroundColor }}
        >
          {/* Logo */}
          {logoUrl && (
            <div className="relative w-52 h-20 md:w-64 md:h-[104px]">
              <Image 
                src={logoUrl}
                alt="Organisation Logo"
                fill
                className="object-contain object-left"
                priority
              />
            </div>
          )}
        </div>

        {/* 2. De SVG Curve - Iets dieper voor balans */}
        <div className="w-full overflow-hidden leading-[0] -mt-[1px]">
          <svg
            className="relative block w-[calc(100%+1.3px)] h-[150px]" 
            data-name="Layer 1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 1200 150"
            preserveAspectRatio="none"
          >
            {/* Diepere curve: Q600,150 betekent dat het diepste punt op 150px ligt */}
            <path
              d="M0,0 L1200,0 L1200,20 Q600,150 0,20 Z"
              style={{ fill: headerBackgroundColor }}
            ></path>
          </svg>
        </div>
      </header>

      {/* 2. MAIN CONTENT */}
      <main className="flex-grow w-full relative z-10">
        {/* OVERLAPPING SECTIE */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-30 -mt-[570px] mb-12">
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 items-stretch">
            
            {/* 1. Omslagfoto (LINKS) - 60% breedte */}
            <div className="lg:col-span-3 h-[720px] rounded-[32px] shadow-sm border border-gray-100/50 overflow-hidden relative group bg-white">
              {headerImageUrl ? (
                <Image 
                  src={headerImageUrl}
                  alt="Omslagfoto"
                  fill
                  className="object-cover transition-transform duration-700 group-hover:scale-105"
                  priority
                />
              ) : (
                <div className="w-full h-full bg-gray-200 flex items-center justify-center text-gray-400">
                  Geen afbeelding
                </div>
              )}
            </div>

            {/* 2. Reisinformatie Modal (RECHTS) - 40% breedte */}
            <div 
              className="lg:col-span-2 h-[720px] rounded-[32px] shadow-sm border border-gray-100/50 p-8 flex flex-col justify-start items-start text-left transition-transform hover:scale-[1.01] relative overflow-hidden"
              style={{ backgroundColor: secondaryColor || '#fff' }}
            >
              {/* 1. HEADER INFO (Titel, Datum, Dagen) */}
              <div className="flex flex-col gap-2 w-full mt-4 relative z-10 shrink-0">
                 <h1 
                   className="text-3xl font-bold leading-tight"
                   style={{ color: textColor }}
                 >
                   {trip.reisnaam}
                 </h1>
                 
                 <p 
                   className="text-lg font-medium"
                   style={{ color: textColor }}
                 >
                   {formattedStartDate} t/m {formattedEndDate}
                 </p>
                 
                 <p 
                   className="text-base opacity-80"
                   style={{ color: textColor }}
                 >
                   ({durationDays} dagen)
                 </p>
              </div>

              {/* 2. PRIJS LABEL BLOK (Promotie & Prijs) */}
              {minPrice > 0 && (
                <div 
                  className="w-full rounded-2xl p-6 flex justify-between items-start mt-12 shadow-sm relative z-10 shrink-0"
                  style={{ backgroundColor: backgroundColor }}
                >
                  {/* LINKS: Promotie Label */}
                  <div 
                    className="font-bold text-2xl leading-tight max-w-[55%]"
                    style={{ color: buttonColor || textColor }}
                  >
                    {(modalConfig as any)?.promotion_label || "Unieke reis"}
                  </div>

                  {/* RECHTS: Prijs Info */}
                  <div className="text-right flex flex-col items-end shrink-0">
                     <span 
                       className="text-lg font-bold opacity-80 mb-0"
                       style={{ color: buttonColor || textColor }}
                     >
                       vanaf p.p.
                     </span>
                     <span 
                       className="text-4xl font-bold"
                       style={{ color: buttonColor || textColor }}
                     >
                       € {formattedPrice}
                     </span>
                  </div>
                </div>
              )}

              {/* 3. FEATURES LIJST (Onderaan) */}
              <div className="flex flex-col gap-3 mt-8 w-full relative z-10 overflow-y-auto">
                {[1, 2, 3, 4, 5].map((num) => {
                  // Data ophalen uit modalConfig
                  const text = (modalConfig as any)?.[`text_field_${num}`];
                  
                  // Alleen tonen als er tekst is
                  if (!text) return null;

                  return (
                    <div key={num} className="flex items-start gap-3">
                       {/* Check Icon */}
                       <div className="mt-1 shrink-0">
                         <svg 
                           xmlns="http://www.w3.org/2000/svg" 
                           viewBox="0 0 24 24" 
                           fill="none" 
                           stroke="currentColor" 
                           strokeWidth="3" 
                           strokeLinecap="round" 
                           strokeLinejoin="round" 
                           className="w-6 h-6"
                           style={{ color: buttonColor || '#000' }}
                         >
                           <polyline points="20 6 9 17 4 12" />
                         </svg>
                       </div>
                       {/* Tekst Veld */}
                       <span 
                         className="text-xl leading-snug"
                         style={{ color: textColor }}
                       >
                         {text}
                       </span>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>
        </div>

        {/* Tab Navigatie en Content */}
        <TabNavigation 
          buttonColor={buttonColor}
          longInfo={resolvedLongInfo}
          faq={faq}
          textColor={textColor}
          startDate={trip.startdatum}
          endDate={trip.einddatum}
          headerBackgroundColor={headerBackgroundColor}
          backgroundColor={backgroundColor}
          secondaryColor={secondaryColor}
          flights={flights}
          accommodations={accommodations || []}
          transport={transport}
          activities={activities}
          personsConfig={personsConfig}
          tripName={trip.reisnaam}
          durationDays={durationDays}
          depositEnabled={depositEnabled}
          depositPercentage={depositPercentage}
          paymentProviders={paymentProviders}
          roomtypes={roomtypes}
          extras={extrasConfig}
          tripId={trip.id}
          organisationId={organisation.id}
        />
      </main>

      {/* 3. FOOTER (Rechthoekig) */}
      <footer 
        className="w-full h-[200px] flex flex-col items-center justify-center text-white relative z-10 mt-auto"
        style={{ backgroundColor: headerBackgroundColor }}
      >
        <div className="text-center opacity-90">
          <p className="font-medium mb-4 text-lg">&copy; {new Date().getFullYear()} {organisationName}</p>
          <div className="flex gap-6 text-sm opacity-70 justify-center">
            <span className="hover:underline cursor-pointer">Algemene Voorwaarden</span>
            <span>•</span>
            <span className="hover:underline cursor-pointer">Privacybeleid</span>
            <span>•</span>
            <span className="hover:underline cursor-pointer">Contact</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
