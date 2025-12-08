import { notFound } from 'next/navigation'
import { createClient } from '@supabase/supabase-js'
import { Roboto } from 'next/font/google'
import PaymentClient from './PaymentClient'
import CloseButton from './CloseButton'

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
    notFound()
  }

  // Get organisation
  const { data: organisation, error: orgError } = await supabase
    .from('organisaties')
    .select('id, bedrijfsnaam')
    .eq('id', paymentData.booking.organisation_id)
    .single()

  if (orgError || !organisation) {
    console.error('[pay] Organisation not found:', orgError)
    notFound()
  }

  // Get organization booking settings for branding
  const { data: orgSettings } = await supabase
    .from('organization_booking_settings')
    .select('branding_primary_color, branding_button_color, branding_background_color')
    .eq('organisatie_id', organisation.id)
    .maybeSingle()

  const payment = {
    ...paymentData,
    organisation,
  }

  const primaryColor = orgSettings?.branding_primary_color || '#000000'
  const buttonColor = orgSettings?.branding_button_color || primaryColor
  const backgroundColor = orgSettings?.branding_background_color || '#f3f4f6'

  // Check if payment is already paid
  if (payment.stripe_status === 'paid' || payment.stripe_status === 'succeeded' || status === 'success') {
    return (
      <div className={`${roboto.variable} font-sans min-h-screen`} style={{ backgroundColor }}>
        <div className="max-w-md mx-auto mt-20 bg-white rounded-xl shadow-sm p-8 text-center">
          <div className="text-green-600 mb-4">
            <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Betaling voltooid</h1>
          <p className="text-gray-600 mb-6">Deze betaling is voldaan.</p>
          <CloseButton buttonColor={buttonColor} />
        </div>
      </div>
    )
  }

  // Payment is pending - show payment form
  return (
    <div className={`${roboto.variable} font-sans min-h-screen`} style={{ backgroundColor }}>
      <div className="max-w-md mx-auto mt-20 bg-white rounded-xl shadow-sm p-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">
          Betaalverzoek van {payment.organisation.bedrijfsnaam}
        </h1>

        <div className="space-y-4 mb-6">
          {payment.description && (
            <div>
              <p className="text-sm text-gray-600 mb-1">Omschrijving</p>
              <p className="text-gray-900">{payment.description}</p>
            </div>
          )}

          {payment.booking.trip && (
            <div>
              <p className="text-sm text-gray-600 mb-1">Reis</p>
              <p className="text-gray-900">{payment.booking.trip.reisnaam}</p>
            </div>
          )}

          <div>
            <p className="text-sm text-gray-600 mb-1">Bedrag</p>
            <p className="text-3xl font-bold text-gray-900">{formatAmount(payment.amount)}</p>
          </div>
        </div>

        <PaymentClient paymentId={payment.id} buttonColor={buttonColor} />
      </div>
    </div>
  )
}

