import { notFound } from 'next/navigation'
import Image from 'next/image'
import { createClient } from '@supabase/supabase-js'
import { Roboto } from 'next/font/google'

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
    notFound()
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

  if (!trip) {
    notFound()
  }

  // 3. Get organization booking settings
  const { data: orgSettings } = await supabase
    .from('organization_booking_settings')
    .select('branding_background_color, branding_header_background_color, branding_logo_url, branding_secondary_color, branding_header_image_url, branding_text_color, branding_button_color, modal_config')
    .eq('organisatie_id', organisation.id)
    .maybeSingle()

  // 4. Get trip booking settings (for modal_config_override)
  const { data: tripSettings } = await supabase
    .from('trip_booking_settings')
    .select('modal_config_override')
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

  // Get organisation name for footer
  const { data: organisationData } = await supabase
    .from('organisaties')
    .select('bedrijfsnaam')
    .eq('id', organisation.id)
    .single()

  const organisationName = organisationData?.bedrijfsnaam || ''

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

  // Get roomtypes for price calculation
  const { data: accommodations } = await supabase
    .from('trip_accommodations')
    .select('id')
    .eq('trip_id', trip.id)

  const accommodationIds = (accommodations || []).map((acc: any) => acc.id)
  let roomtypes: any[] = []

  if (accommodationIds.length > 0) {
    const { data: roomTypesData } = await supabase
      .from('room_type_counts')
      .select('price_per_person, is_bookable')
      .in('accommodation_id', accommodationIds)
      .eq('is_bookable', true)

    roomtypes = roomTypesData || []
  }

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
            <div className="lg:col-span-3 h-[720px] rounded-[32px] shadow-2xl overflow-hidden relative group bg-white">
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
            {/* AANGEPAST: 'justify-between' verwijderd, nu 'justify-start' zodat alles bovenaan aansluit */}
            <div 
              className="lg:col-span-2 h-[720px] rounded-[32px] shadow-2xl p-8 flex flex-col justify-start items-start text-left transition-transform hover:scale-[1.01] relative overflow-hidden"
              style={{ backgroundColor: secondaryColor || '#fff' }}
            >
              {/* BOVEN: Informatie (Titel, Datum, Dagen) */}
              <div className="flex flex-col gap-2 w-full mt-4 relative z-10">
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

              {/* ONDER: Prijs Label (Breed Blok) */}
              {/* AANGEPAST: 'mt-auto' vervangen door 'mt-12'. Hierdoor staat hij vast onder de tekst, niet op de bodem. */}
              {minPrice > 0 && (
                <div 
                  className="w-full rounded-2xl p-6 flex justify-between items-start mt-12 shadow-sm relative z-10"
                  style={{ backgroundColor: backgroundColor }}
                >
                  {/* LINKS: Promotie Label */}
                  {/* AANGEPAST: color is nu settings.branding_button_color */}
                  <div 
                    className="font-bold text-2xl leading-tight max-w-[55%]"
                    style={{ color: buttonColor || textColor }}
                  >
                    {(modalConfig as any)?.promotion_label || "Unieke reis"}
                  </div>

                  {/* RECHTS: Prijs Info (NU OOK ACCENTKLEUR) */}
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
            </div>

          </div>
        </div>

        {/* Rest van de content */}
        <div className="max-w-7xl mx-auto px-4 py-12">
          {/* Tijdelijke placeholder */}
          <p className="text-gray-500 text-center mt-10">Hier komt straks de boekingsmodule...</p>
        </div>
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
