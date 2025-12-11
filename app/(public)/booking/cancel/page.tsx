import Image from 'next/image'
import Link from 'next/link'
import { createClient } from '@supabase/supabase-js'
import { Roboto } from 'next/font/google'
import BookingNotFound from '@/components/public/BookingNotFound'
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/utils/public-page-defaults'

const roboto = Roboto({ 
  subsets: ['latin'], 
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
})

interface PageProps {
  searchParams: Promise<{
    booking_id?: string
  }>
}

export default async function BookingCancelPage({ searchParams }: PageProps) {
  console.log('[booking/cancel] Page called')
  const params = await searchParams
  console.log('[booking/cancel] Search params:', params)
  const bookingId = params.booking_id
  console.log('[booking/cancel] Booking ID:', bookingId)

  if (!bookingId) {
    console.error('[booking/cancel] No booking ID provided')
    return (
      <BookingNotFound 
        organisation={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
      />
    )
  }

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

  // 1. Get booking to find organisation_id
  const { data: booking, error: bookingError } = await supabase
    .from('bookings')
    .select('id, organisation_id, trip_id')
    .eq('id', bookingId)
    .maybeSingle()

  if (bookingError) {
    console.error('[booking/cancel] Error fetching booking:', bookingError)
    return (
      <BookingNotFound 
        organisation={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
      />
    )
  }

  if (!booking) {
    console.error('[booking/cancel] Booking not found:', bookingId)
    return (
      <BookingNotFound 
        organisation={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
      />
    )
  }

  // 2. Get trip to find orgSlug and tripSlug for the return link
  const { data: trip, error: tripError } = await supabase
    .from('trips')
    .select('id, slug, organisatie_id')
    .eq('id', booking.trip_id)
    .maybeSingle()

  if (tripError) {
    console.error('[booking/cancel] Error fetching trip:', tripError)
    return (
      <BookingNotFound 
        organisation={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
      />
    )
  }

  if (!trip) {
    console.error('[booking/cancel] Trip not found:', booking.trip_id)
    return (
      <BookingNotFound 
        organisation={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
      />
    )
  }

  // 3. Get organisation for contact info
  const { data: organisation, error: orgError } = await supabase
    .from('organisaties')
    .select('id, bedrijfsnaam, email, telefoon, slug')
    .eq('id', booking.organisation_id)
    .maybeSingle()

  if (orgError) {
    console.error('[booking/cancel] Error fetching organisation:', orgError)
    return (
      <BookingNotFound 
        organisation={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
      />
    )
  }

  if (!organisation) {
    console.error('[booking/cancel] Organisation not found:', booking.organisation_id)
    return (
      <BookingNotFound 
        organisation={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
      />
    )
  }

  // 4. Get organization booking settings for branding
  const { data: orgSettings, error: settingsError } = await supabase
    .from('organization_booking_settings')
    .select('branding_header_background_color, branding_logo_url, branding_secondary_color, branding_background_color, branding_button_color')
    .eq('organisatie_id', booking.organisation_id)
    .maybeSingle()

  if (settingsError) {
    console.error('[booking/cancel] Error fetching organization booking settings:', settingsError)
    console.error('[booking/cancel] Settings error details:', JSON.stringify(settingsError, null, 2))
    // Don't throw - use defaults instead
  }

  if (!orgSettings) {
    console.warn('[booking/cancel] No organization booking settings found for organisation:', booking.organisation_id)
  }

  const headerBackgroundColor = orgSettings?.branding_header_background_color || '#F9F4E8'
  const logoUrl = orgSettings?.branding_logo_url || null
  const secondaryColor = orgSettings?.branding_secondary_color || '#ffffff'
  const backgroundColor = orgSettings?.branding_background_color || '#f3f4f6'

  // Get contact info
  const organisationEmail = organisation.email || '[organisatie.mail]'
  const organisationPhone = organisation.telefoon || '[organisatie.telefoon]'

  // Build return link to booking page
  const orgSlug = organisation.slug || organisation.bedrijfsnaam.toLowerCase().replace(/\s+/g, '-')
  const tripSlug = trip.slug || 'trip'
  const returnLink = `/book/${orgSlug}/${tripSlug}`

  return (
    <div 
      className={`min-h-screen flex flex-col w-full ${roboto.className}`}
      style={{ backgroundColor }}
    >
      {/* 1. HEADER */}
      <header className="relative w-full z-0">
        {/* Main Header Area */}
        <div 
          className="w-full h-[200px] flex items-center justify-center"
          style={{ backgroundColor: headerBackgroundColor }}
        >
          {logoUrl && (
            <div className="relative w-52 h-20 md:w-64 md:h-[104px]">
              <Image 
                src={logoUrl}
                alt="Organisation Logo"
                fill
                className="object-contain"
                priority
              />
            </div>
          )}
        </div>
      </header>

      {/* 2. MAIN CONTENT */}
      <main className="flex-grow w-full relative z-10 flex items-center justify-center py-20">
        <div 
          className="max-w-3xl mx-auto mt-20 p-12 rounded-[32px] shadow-xl text-center"
          style={{ backgroundColor: secondaryColor }}
        >
          {/* Het Rode Vlak (Betaling mislukt) */}
          <div className="bg-[#FFEEED] rounded-2xl p-8 mb-8">
            <h1 className="text-2xl font-bold mb-4 text-gray-800">
              Betaling niet gelukt
            </h1>
            <p className="text-gray-700 mb-4">
              Er is iets misgegaan tijdens het verwerken van uw betaling. Uw boeking is nog niet voltooid.
            </p>
            <div className="text-gray-700">
              <p className="font-bold mb-2">Let op!</p>
              <p>Uw plek is <strong>nog niet gegarandeerd</strong> totdat de betaling succesvol is afgerond.</p>
            </div>
          </div>

          {/* Hulp Sectie */}
          <div className="text-gray-600 mb-8">
            <p>
              Hulp nodig? U kunt ons mailen op <a href={`mailto:${organisationEmail}`} className="underline">{organisationEmail}</a> of bellen op <a href={`tel:${organisationPhone}`} className="underline">{organisationPhone}</a>. Wij helpen u graag verder.
            </p>
          </div>

          {/* CTA Knop */}
          <Link
            href={returnLink}
            className="w-full py-4 rounded-xl font-bold text-lg hover:brightness-95 transition block text-center border-2 border-gray-800"
            style={{ 
              backgroundColor: backgroundColor,
              color: '#000000'
            }}
          >
            Terug naar reisinformatie
          </Link>
        </div>
      </main>

      {/* 3. FOOTER */}
      <footer 
        className="w-full h-[200px] flex flex-col items-center justify-center text-white relative z-10 mt-auto"
        style={{ backgroundColor: headerBackgroundColor }}
      >
        <div className="text-center opacity-90">
          <p className="font-medium mb-4 text-lg">&copy; {new Date().getFullYear()} {organisation.bedrijfsnaam}</p>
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

