import { createClient } from '@supabase/supabase-js'
import CompleteProfileForm from './CompleteProfileForm'
import PublicPageLayout from '@/components/public/PublicPageLayout'
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/utils/public-page-defaults'

interface PageProps {
  searchParams: Promise<{ token?: string }>
}

export default async function CompleteProfilePage({ searchParams }: PageProps) {
  const { token } = await searchParams

  if (!token) {
    return (
      <PublicPageLayout
        settings={DEFAULT_BRANDING}
        organisation={DEFAULT_ORG_INFO}
        maxWidth="max-w-md"
      >
        <div className="p-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Link ongeldig</h1>
          <p className="text-gray-600">Deze link is niet geldig. Controleer of u de volledige link heeft gebruikt.</p>
        </div>
      </PublicPageLayout>
    )
  }

  // Initialize Supabase admin client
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

  // Step 1: Validate token
  const { data: tokenData, error: tokenError } = await supabase
    .from('booking_completion_tokens')
    .select('id, booking_id, expires_at, used_at')
    .eq('token', token)
    .single()

  if (tokenError || !tokenData) {
    return (
      <PublicPageLayout
        settings={DEFAULT_BRANDING}
        organisation={DEFAULT_ORG_INFO}
        maxWidth="max-w-md"
      >
        <div className="p-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Link niet meer geldig</h1>
          <p className="text-gray-600">Deze link is niet meer geldig of bestaat niet.</p>
        </div>
      </PublicPageLayout>
    )
  }

  // Step 2: Check if token is expired
  if (tokenData.expires_at && new Date(tokenData.expires_at) < new Date()) {
    return (
      <PublicPageLayout
        settings={DEFAULT_BRANDING}
        organisation={DEFAULT_ORG_INFO}
        maxWidth="max-w-md"
      >
        <div className="p-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Link verlopen</h1>
          <p className="text-gray-600">Deze link is verlopen. Neem contact op met uw reisorganisatie voor een nieuwe link.</p>
        </div>
      </PublicPageLayout>
    )
  }

  // Step 3: Check if token is already used
  if (tokenData.used_at) {
    return (
      <PublicPageLayout
        settings={DEFAULT_BRANDING}
        organisation={DEFAULT_ORG_INFO}
        maxWidth="max-w-md"
      >
        <div className="p-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Link al gebruikt</h1>
          <p className="text-gray-600">Deze link is al gebruikt. Als u uw gegevens wilt aanpassen, neem dan contact op met uw reisorganisatie.</p>
        </div>
      </PublicPageLayout>
    )
  }

  // Step 4: Fetch booking with related data
  const { data: booking, error: bookingError } = await supabase
    .from('bookings')
    .select(`
      id,
      booking_number,
      total_amount,
      deposit_amount,
      payment_status,
      booking_status,
      organisation_id,
      room_selection,
      trip:trips!left(
        id,
        reisnaam,
        startdatum,
        einddatum
      ),
      booking_pilgrims(
        id,
        first_name,
        last_name,
        email,
        type,
        birthdate,
        gender,
        phone,
        address,
        postal_code,
        city,
        country,
        person_type_label,
        preferred_roomtype,
        noodcontact_naam,
        noodcontact_mobiel,
        noodcontact_relatie,
        paspoort_document_url,
        nationaliteit,
        paspoortnummer,
        paspoort_vervaldatum,
        medische_aandoeningen,
        rolstoel
      )
    `)
    .eq('id', tokenData.booking_id)
    .single()

  if (bookingError || !booking) {
    console.error('[Complete Profile] Error fetching booking:', {
      error: bookingError,
      message: bookingError?.message,
      details: bookingError?.details,
      hint: bookingError?.hint,
      code: bookingError?.code
    })
    return (
      <PublicPageLayout
        settings={DEFAULT_BRANDING}
        organisation={DEFAULT_ORG_INFO}
        maxWidth="max-w-md"
      >
        <div className="p-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Fout opgetreden</h1>
          <p className="text-gray-600">Er is een fout opgetreden bij het ophalen van de boeking. Probeer het later opnieuw.</p>
        </div>
      </PublicPageLayout>
    )
  }

  // Get main booker
  const mainBooker = booking.booking_pilgrims?.find((p: any) => p.type === 'main')

  if (!mainBooker) {
    return (
      <PublicPageLayout
        settings={DEFAULT_BRANDING}
        organisation={DEFAULT_ORG_INFO}
        maxWidth="max-w-md"
      >
        <div className="p-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Gegevens niet gevonden</h1>
          <p className="text-gray-600">De hoofdboeker gegevens konden niet worden gevonden.</p>
        </div>
      </PublicPageLayout>
    )
  }

  // Step 4.5: "Soft Reset" - Check if this is a fresh session
  // We use passport number as the indicator for a "seriously edited" profile.
  // Users typically fill in passport details last, so if it's empty, they haven't
  // reached the room selection section yet. In that case, mask preferred_roomtype to null.
  const isFreshSession = !mainBooker.paspoortnummer || mainBooker.paspoortnummer.trim() === ''
  
  if (isFreshSession && booking.booking_pilgrims) {
    // Soft reset: Clear preferred_roomtype for all pilgrims
    // This ensures users must actively choose their room assignment
    // Only when passport number is filled will we show their saved room preferences
    booking.booking_pilgrims = booking.booking_pilgrims.map((pilgrim: any) => ({
      ...pilgrim,
      preferred_roomtype: null
    }))
  }

  // Step 5: Get organisation with contact details
  const { data: organisation, error: orgError } = await supabase
    .from('organisaties')
    .select('id, bedrijfsnaam, adres, postcode, plaats, telefoon, email')
    .eq('id', booking.organisation_id)
    .single()

  if (orgError || !organisation) {
    console.error('[Complete Profile] Organisation not found:', orgError)
    return (
      <PublicPageLayout
        settings={DEFAULT_BRANDING}
        organisation={DEFAULT_ORG_INFO}
        maxWidth="max-w-md"
      >
        <div className="p-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Fout opgetreden</h1>
          <p className="text-gray-600">Organisatie gegevens konden niet worden opgehaald.</p>
        </div>
      </PublicPageLayout>
    )
  }

  // Step 6: Fetch organization booking settings for styling
  const { data: orgSettings, error: settingsError } = await supabase
    .from('organization_booking_settings')
    .select(`
      branding_primary_color,
      branding_button_color,
      branding_background_color,
      branding_header_background_color,
      branding_logo_url,
      branding_secondary_color
    `)
    .eq('organisatie_id', booking.organisation_id)
    .maybeSingle()

  if (settingsError) {
    console.error('[Complete Profile] Error fetching settings:', settingsError)
  }

  const primaryColor = orgSettings?.branding_primary_color || '#000000'
  const buttonColor = orgSettings?.branding_button_color || primaryColor
  const backgroundColor = orgSettings?.branding_background_color || '#f3f4f6'
  const headerBackgroundColor = orgSettings?.branding_header_background_color || '#000000'
  const logoUrl = orgSettings?.branding_logo_url || null
  const secondaryColor = orgSettings?.branding_secondary_color || '#ffffff'

  const settings = {
    primaryColor,
    buttonColor,
    backgroundColor,
    headerBackgroundColor,
    logoUrl,
    secondaryColor,
  }

  // Pass data to client component wrapped in PublicPageLayout
  return (
    <PublicPageLayout
      settings={{
        branding_primary_color: buttonColor,
        branding_header_background_color: headerBackgroundColor,
        branding_background_color: backgroundColor,
        branding_logo_url: logoUrl,
      }}
      organisation={{
        bedrijfsnaam: organisation.bedrijfsnaam || '',
        email: organisation.email || null,
        telefoon: organisation.telefoon || null,
      }}
      maxWidth="max-w-3xl"
    >
      <CompleteProfileForm booking={booking} token={token} settings={settings} organisation={organisation} />
    </PublicPageLayout>
  )
}

