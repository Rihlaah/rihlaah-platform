import { createClient } from '@supabase/supabase-js'
import { Roboto } from 'next/font/google'
import Image from 'next/image'
import PaymentClient from './PaymentClient'
import BookingNotFound from '@/components/public/BookingNotFound'
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/utils/public-page-defaults'

const roboto = Roboto({ 
  subsets: ['latin'], 
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
})

interface PageProps {
  params: Promise<{
    id: string
  }>
  searchParams: Promise<{
    status?: string
  }>
}

// Helper function to format amount
function formatAmount(amount: number | string | null): string {
  if (!amount) return '€ 0,00'
  
  const numAmount = typeof amount === 'string' ? parseFloat(amount) : amount
  
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numAmount)
}

export default async function PaymentPage({ params, searchParams }: PageProps) {
  const { id: paymentId } = await params
  const { status } = await searchParams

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

  // Fetch payment with booking and organisation
  const { data: paymentData, error: paymentError } = await supabase
    .from('booking_payments')
    .select(`
      id,
      amount,
      currency,
      payment_type,
      stripe_status,
      description,
      booking:bookings!inner(
        id,
        booking_number,
        organisation_id,
        trip:trips!inner(
          id,
          reisnaam
        )
      )
    `)
    .eq('id', paymentId)
    .single()

  if (paymentError || !paymentData) {
    console.error('[pay] Payment not found:', paymentError)
    return (
      <BookingNotFound 
        organisation={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
      />
    )
  }

  // Get organisation with contact details
  const { data: organisation, error: orgError } = await supabase
    .from('organisaties')
    .select('id, bedrijfsnaam, adres, postcode, plaats, telefoon, email')
    .eq('id', paymentData.booking.organisation_id)
    .single()

  if (orgError || !organisation) {
    console.error('[pay] Organisation not found:', orgError)
    return (
      <BookingNotFound 
        organisation={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
      />
    )
  }

  // Get organization booking settings for branding
  const { data: orgSettings } = await supabase
    .from('organization_booking_settings')
    .select(`
      branding_primary_color,
      branding_button_color,
      branding_background_color,
      branding_header_background_color,
      branding_logo_url,
      branding_secondary_color
    `)
    .eq('organisatie_id', organisation.id)
    .maybeSingle()

  const payment = {
    ...paymentData,
    organisation,
  }

  const primaryColor = orgSettings?.branding_primary_color || '#000000'
  const buttonColor = orgSettings?.branding_button_color || primaryColor
  const backgroundColor = orgSettings?.branding_background_color || '#f3f4f6'
  const headerBackgroundColor = orgSettings?.branding_header_background_color || '#000000'
  const logoUrl = orgSettings?.branding_logo_url || null
  const secondaryColor = orgSettings?.branding_secondary_color || '#ffffff'

  // Format organisation address
  const formatAddress = () => {
    const parts = []
    if (organisation.adres) parts.push(organisation.adres)
    if (organisation.postcode && organisation.plaats) {
      parts.push(`${organisation.postcode} ${organisation.plaats}`)
    } else if (organisation.postcode) {
      parts.push(organisation.postcode)
    } else if (organisation.plaats) {
      parts.push(organisation.plaats)
    }
    return parts.join('\n')
  }

  // Check if payment is already paid
  if (payment.stripe_status === 'paid' || payment.stripe_status === 'succeeded' || status === 'success') {
    return (
      <div 
        className={`min-h-screen flex flex-col w-full ${roboto.className}`}
        style={{ backgroundColor }}
      >
        {/* 1. HEADER */}
        <header className="relative w-full z-0">
          {/* 1. Main Header Area */}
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

          {/* 2. De SVG Curve */}
          <div className="w-full overflow-hidden leading-[0] -mt-[1px]">
            <svg
              className="relative block w-[calc(100%+1.3px)] h-[150px]" 
              data-name="Layer 1"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 1200 150"
              preserveAspectRatio="none"
            >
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
          <div className="max-w-[896px] mx-auto px-4 sm:px-6 lg:px-8 relative z-30 -mt-[400px] mb-12">
            <div className="bg-white rounded-[32px] shadow-xl p-12 text-center min-h-[500px] flex flex-col justify-center">
              <div className="text-green-600 mb-4">
                <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">Bedankt voor uw betaling!</h1>
              <p className="text-lg text-gray-600 mb-6">We hebben uw betaling in goede orde ontvangen. Wij gaan aan de slag om een overgetelijke reis voor u voor te bereiden!</p>
            </div>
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

  // Payment is pending - show payment form
  return (
    <div 
      className={`min-h-screen flex flex-col w-full ${roboto.className}`}
      style={{ backgroundColor }}
    >
      {/* 1. HEADER */}
      <header className="relative w-full z-0">
        {/* 1. Main Header Area */}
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

        {/* 2. De SVG Curve */}
        <div className="w-full overflow-hidden leading-[0] -mt-[1px]">
          <svg
            className="relative block w-[calc(100%+1.3px)] h-[150px]" 
            data-name="Layer 1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 1200 150"
            preserveAspectRatio="none"
          >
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
        <div className="max-w-[896px] mx-auto px-4 sm:px-6 lg:px-8 relative z-30 -mt-[400px] mb-12">
          <div className="bg-white rounded-[32px] shadow-xl p-12 text-center min-h-[500px] flex flex-col justify-center">
            {/* Title */}
            <h1 className="text-3xl font-bold text-gray-900 mb-8">
              Betaalverzoek van {payment.organisation.bedrijfsnaam}
            </h1>

            {/* Payment Details */}
            <div className="space-y-6 mb-8">
              {/* Boekingsnummer */}
              {payment.booking.booking_number && (
                <div>
                  <p className="text-base text-gray-600 mb-1">Boekingsnummer</p>
                  <p className="text-lg text-gray-900">#{payment.booking.booking_number}</p>
                </div>
              )}

              {/* Omschrijving */}
              {payment.description && (
                <div>
                  <p className="text-base text-gray-600 mb-1">Omschrijving</p>
                  <p className="text-lg text-gray-900">{payment.description}</p>
                </div>
              )}

              {/* Reis */}
              {payment.booking.trip && (
                <div>
                  <p className="text-base text-gray-600 mb-1">Reis</p>
                  <p className="text-lg text-gray-900">{payment.booking.trip.reisnaam}</p>
                </div>
              )}

              {/* Te betalen */}
              <div>
                <p className="text-lg text-gray-600 mb-2">Te betalen</p>
                <p className="text-5xl font-bold text-gray-900">{formatAmount(payment.amount)}</p>
              </div>
            </div>

            {/* Payment Button */}
            <PaymentClient paymentId={payment.id} buttonColor={buttonColor} />
          </div>
        </div>
      </main>

      {/* 3. FOOTER */}
      <footer 
        className="w-full h-[200px] flex flex-col items-center justify-center text-white relative z-10 mt-auto"
        style={{ backgroundColor: headerBackgroundColor }}
      >
        <div className="text-center opacity-90">
          <p className="font-medium mb-4 text-lg">&copy; {new Date().getFullYear()} {payment.organisation.bedrijfsnaam}</p>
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

