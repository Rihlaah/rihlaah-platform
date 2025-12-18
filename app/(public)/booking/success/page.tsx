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
    booking?: string  // Edge Function flow uses 'booking' instead of 'booking_id'
    session_id?: string
    token?: string    // Edge Function flow uses 'token'
    method?: string
  }>
}

// Helper function to format payment method
function formatPaymentMethod(paymentMethod: string | null): string {
  if (!paymentMethod) return 'Onbekend'
  
  const method = paymentMethod.toLowerCase()
  
  // Map database values to display names
  const paymentMethodMap: Record<string, string> = {
    // Payment regulation (full/deposit) - alleen als fallback
    'full': 'Volledig betaald',
    'deposit': 'Aanbetaling',
    // Payment providers (deze hebben prioriteit)
    'cash': 'Contant betalen op kantoor',
    'ideal': 'iDEAL',
    'bancontact': 'Bancontact',
    'credit_card': 'Creditcard',
    'credit_debit': 'Creditcard',
    'card': 'Creditcard',
    'sofort': 'Sofort',
    'giropay': 'Giropay',
    'eps': 'EPS',
    'p24': 'Przelewy24',
    'sepa_debit': 'SEPA Direct Debit',
  }
  
  // Check exact match first
  if (paymentMethodMap[method]) {
    return paymentMethodMap[method]
  }
  
  // Check if it contains any known method
  for (const [key, value] of Object.entries(paymentMethodMap)) {
    if (method.includes(key)) {
      return value
    }
  }
  
  // Return capitalized version if no match
  return paymentMethod.charAt(0).toUpperCase() + paymentMethod.slice(1)
}

// Helper function to format amount
function formatAmount(amount: number | string | null): string {
  if (!amount) return '€ 0,-'
  
  const numAmount = typeof amount === 'string' ? parseFloat(amount) : amount
  
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numAmount)
}

// Helper function to format date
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

export default async function BookingSuccessPage({ searchParams }: PageProps) {
  console.log('[booking/success] Page called')
  const params = await searchParams
  console.log('[booking/success] Search params:', params)
  
  // Support both flows:
  // - Next.js API route flow: uses 'booking_id'
  // - Edge Function flow: uses 'booking'
  const bookingId = params.booking_id || params.booking
  console.log('[booking/success] Booking ID:', bookingId)

  if (!bookingId) {
    console.error('[booking/success] No booking ID provided')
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

  // 1. Get booking to find organisation_id and trip_id
  const { data: booking, error: bookingError } = await supabase
    .from('bookings')
    .select('id, booking_number, organisation_id, trip_id, pilgrims_count, total_amount, deposit_amount, payment_method, payment_provider, payment_status')
    .eq('id', bookingId)
    .maybeSingle()

  if (bookingError) {
    console.error('[booking/success] Error fetching booking:', bookingError)
    return (
      <BookingNotFound 
        organisation={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
      />
    )
  }

  if (!booking) {
    console.error('[booking/success] Booking not found:', bookingId)
    return (
      <BookingNotFound 
        organisation={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
      />
    )
  }

  // 2. Get trip for trip name and dates
  const { data: trip, error: tripError } = await supabase
    .from('trips')
    .select('id, reisnaam, startdatum, einddatum, slug')
    .eq('id', booking.trip_id)
    .maybeSingle()

  if (tripError) {
    console.error('[booking/success] Error fetching trip:', tripError)
    return (
      <BookingNotFound 
        organisation={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
      />
    )
  }

  if (!trip) {
    console.error('[booking/success] Trip not found:', booking.trip_id)
    return (
      <BookingNotFound 
        organisation={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
      />
    )
  }

  // 3. Get organisation for contact info and slug
  const { data: organisation, error: orgError } = await supabase
    .from('organisaties')
    .select('id, bedrijfsnaam, email, telefoon, slug')
    .eq('id', booking.organisation_id)
    .maybeSingle()

  if (orgError) {
    console.error('[booking/success] Error fetching organisation:', orgError)
    return (
      <BookingNotFound 
        organisation={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
      />
    )
  }

  if (!organisation) {
    console.error('[booking/success] Organisation not found:', booking.organisation_id)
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
    console.error('[booking/success] Error fetching organization booking settings:', settingsError)
    console.error('[booking/success] Settings error details:', JSON.stringify(settingsError, null, 2))
    // Don't throw - use defaults instead
  }

  if (!orgSettings) {
    console.warn('[booking/success] No organization booking settings found for organisation:', booking.organisation_id)
  }

  const headerBackgroundColor = orgSettings?.branding_header_background_color || '#F9F4E8'
  const logoUrl = orgSettings?.branding_logo_url || null
  const secondaryColor = orgSettings?.branding_secondary_color || '#ffffff'
  const backgroundColor = orgSettings?.branding_background_color || '#f3f4f6'

  // Get contact info
  const organisationEmail = organisation.email || '[organisatie.email]'
  const organisationPhone = organisation.telefoon || '[organisatie.telefoon]'

  // Build return link to booking page
  const orgSlug = organisation.slug || organisation.bedrijfsnaam.toLowerCase().replace(/\s+/g, '-')
  const tripSlug = trip.slug || 'trip'
  const returnLink = `/book/${orgSlug}/${tripSlug}`

  // Format dates
  const formattedStartDate = formatDate(trip.startdatum)
  const formattedEndDate = formatDate(trip.einddatum)
  const dateRange = formattedStartDate && formattedEndDate 
    ? `${formattedStartDate} t/m ${formattedEndDate}`
    : formattedStartDate || formattedEndDate || 'Datum niet beschikbaar'

  // Format payment method - gebruik payment_provider als die beschikbaar is, anders fallback naar payment_method
  const displayPaymentMethod = params.method === 'cash' 
    ? 'Contant betalen op kantoor'
    : booking.payment_provider 
      ? formatPaymentMethod(booking.payment_provider)
      : formatPaymentMethod(booking.payment_method)

  // Bereken betaald en openstaand bedrag op basis van payment_status
  const totalAmount = booking.total_amount || 0
  const depositAmount = booking.deposit_amount || 0
  
  // Bepaal het werkelijk betaalde bedrag o.b.v. status
  let paidAmount = 0
  
  if (booking.payment_status === 'paid') {
    // Alleen als status echt 'paid' is (bijv. Stripe) is alles betaald
    paidAmount = totalAmount
  } else if (booking.payment_status === 'deposit_paid') {
    // Bij aanbetaling
    paidAmount = depositAmount
  } else {
    // Bij 'unpaid' (zoals Cash) of andere status
    paidAmount = 0
  }
  
  // Het openstaande bedrag is simpelweg Totaal - Betaald
  const outstandingAmount = totalAmount - paidAmount

  // ---------------------------------------------------------
  // CASH PAYMENT: Generate token and send confirmation email
  // For online payments, the Stripe webhook handles this
  // ---------------------------------------------------------
  if (params.method === 'cash') {
    console.log('[booking/success] Cash payment detected, sending confirmation email')
    
    try {
      // Check if token already exists (to prevent duplicate emails on page refresh)
      const { data: existingToken } = await supabase
        .from('booking_completion_tokens')
        .select('id, token')
        .eq('booking_id', bookingId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      let completionToken: string | null = null

      if (existingToken) {
        console.log('[booking/success] Token already exists, skipping generation')
        completionToken = existingToken.token
      } else {
        // Generate completion token
        const { data: tokenRow, error: tokenError } = await supabase.rpc(
          'rpc_generate_booking_completion_token',
          { p_booking_id: bookingId }
        )

        if (tokenError) {
          console.error('[booking/success] Error generating completion token:', tokenError)
        } else if (tokenRow && tokenRow.length > 0) {
          completionToken = tokenRow[0].token
          console.log('[booking/success] Completion token generated successfully')
        }
      }

      // Send confirmation email via internal API
      if (completionToken) {
        const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
        const adminSecret = process.env.ADMIN_SECRET || 'internal-secret-key-change-in-production'

        try {
          const emailResponse = await fetch(`${siteUrl}/api/internal/send-booking-confirmation`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-admin-secret': adminSecret,
            },
            body: JSON.stringify({
              bookingId: bookingId,
              token: completionToken,
              organisationId: booking.organisation_id,
            }),
          })

          if (!emailResponse.ok) {
            const errorText = await emailResponse.text()
            console.error('[booking/success] Email API returned error:', emailResponse.status, errorText)
          } else {
            console.log('[booking/success] Confirmation email sent successfully')
          }
        } catch (emailError) {
          console.error('[booking/success] Error calling email API:', emailError)
        }
      }
    } catch (cashFlowError) {
      console.error('[booking/success] Error in cash payment email flow:', cashFlowError)
      // Non-critical: continue showing success page
    }
  }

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
          className="max-w-3xl mx-auto mt-20 p-12 rounded-[32px] shadow-xl text-center mb-20"
          style={{ backgroundColor: secondaryColor }}
        >
          {/* Header Sectie */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold mb-4 text-gray-900">
              Bedankt! Uw boeking is succesvol afgerond.
            </h1>
            <p className="text-gray-600 mb-2">
              We hebben uw betaling ontvangen en uw boeking is bevestigd. U ontvangt binnen enkele minuten een boekingsbevestiging per mail.
            </p>
            <p className="text-xs text-gray-400 mb-8">
              Geen e-mail ontvangen? Controleer uw spamfolder of neem contact op met{' '}
              <a href={`mailto:${organisationEmail}`} className="underline">
                {organisationEmail}
              </a>
            </p>
          </div>

          {/* Boekingsoverzicht (Het Beige Vlak) */}
          <div 
            className="rounded-2xl p-8 mb-8 max-w-lg mx-auto"
            style={{ backgroundColor }}
          >
            <h2 className="font-bold text-xl mb-6 text-center text-gray-900">
              Boekingsoverzicht
            </h2>
            
            {/* Grid Layout voor details */}
            <div className="grid grid-cols-2 gap-y-2">
              {/* Boekingsnummer */}
              <div className="text-right font-bold text-gray-700 pr-4">
                Boekingsnummer:
              </div>
              <div className="text-left text-gray-900">
                {booking.booking_number}
              </div>

              {/* Reis */}
              <div className="text-right font-bold text-gray-700 pr-4">
                Reis:
              </div>
              <div className="text-left text-gray-900">
                {trip.reisnaam}
              </div>

              {/* Reisdata */}
              <div className="text-right font-bold text-gray-700 pr-4">
                Reisdata:
              </div>
              <div className="text-left text-gray-900">
                {dateRange}
              </div>

              {/* Aantal reizigers */}
              <div className="text-right font-bold text-gray-700 pr-4">
                Aantal reizigers:
              </div>
              <div className="text-left text-gray-900">
                {booking.pilgrims_count}
              </div>

              {/* Totaal bedrag */}
              <div className="text-right font-bold text-gray-700 pr-4">
                Totaal bedrag:
              </div>
              <div className="text-left text-gray-900">
                {formatAmount(booking.total_amount)}
              </div>

              {/* Betaald */}
              <div className="text-right font-bold text-gray-700 pr-4">
                Betaald:
              </div>
              <div className="text-left text-gray-900">
                {formatAmount(paidAmount)}
              </div>

              {/* Openstaand */}
              <div className="text-right font-bold text-gray-700 pr-4">
                Openstaand:
              </div>
              <div className="text-left text-gray-900">
                {formatAmount(outstandingAmount)}
              </div>

              {/* Betaalmethode */}
              <div className="text-right font-bold text-gray-700 pr-4">
                Betaalmethode:
              </div>
              <div className="text-left text-gray-900">
                {displayPaymentMethod}
              </div>
            </div>
          </div>

          {/* Instructies (Stappen) */}
          <div className="text-center mx-auto max-w-xl space-y-1 text-gray-700 mb-8 leading-relaxed">
            <p>Stap 1: Controleer uw gegevens in de bevestigingsmail.</p>
            <p>Stap 2: U ontvangt een mail om uw gegevens en die van uw mede-reizigers in te vullen.</p>
            <p>Stap 3: Een aantal dagen voor vertrek ontvangt u een mail met een link om een account aan te maken in onze pelgrim-app.</p>
          </div>

          {/* Contact */}
          <div className="text-gray-600 mb-12">
            <p>
              Voor vragen kunt u ons mailen op{' '}
              <a href={`mailto:${organisationEmail}`} className="underline">
                {organisationEmail}
              </a>
              {' '}of bellen op{' '}
              <a href={`tel:${organisationPhone}`} className="underline">
                {organisationPhone}
              </a>
            </p>
          </div>

          {/* CTA Knop */}
          <Link
            href={returnLink}
            className="inline-block px-12 py-4 rounded-xl font-bold text-lg hover:brightness-95 transition"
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

