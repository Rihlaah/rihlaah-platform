import { createClient } from '@supabase/supabase-js';

import PublicPageLayout from '@/components/public/PublicPageLayout';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';

import CompleteProfileForm from './CompleteProfileForm';

interface PageProps {
  searchParams: Promise<{ token?: string }>;
}

// Helper function to fetch organization branding
async function fetchOrganizationBranding(
  supabase: any,
  organisationId: string | null,
): Promise<{ settings: any; organisation: any }> {
  if (!organisationId) {
    return {
      settings: DEFAULT_BRANDING,
      organisation: DEFAULT_ORG_INFO,
    };
  }

  try {
    // Fetch organisation
    const { data: organisation, error: orgError } = await supabase
      .from('organisaties')
      .select('id, bedrijfsnaam, email, telefoon')
      .eq('id', organisationId)
      .maybeSingle();

    if (orgError || !organisation) {
      console.error('[Complete Profile] Error fetching organisation:', orgError);
      return {
        settings: DEFAULT_BRANDING,
        organisation: DEFAULT_ORG_INFO,
      };
    }

    // Fetch organization booking settings
    const { data: orgSettings, error: settingsError } = await supabase
      .from('organization_booking_settings')
      .select(
        `
        branding_primary_color,
        branding_button_color,
        branding_background_color,
        branding_header_background_color,
        branding_logo_url,
        branding_secondary_color
      `,
      )
      .eq('organisatie_id', organisationId)
      .maybeSingle();

    if (settingsError) {
      console.error('[Complete Profile] Error fetching settings:', settingsError);
    }

    const settings = {
      branding_primary_color:
        orgSettings?.branding_button_color ||
        orgSettings?.branding_primary_color ||
        DEFAULT_BRANDING.branding_primary_color,
      branding_header_background_color:
        orgSettings?.branding_header_background_color ||
        DEFAULT_BRANDING.branding_header_background_color,
      branding_background_color:
        orgSettings?.branding_background_color || DEFAULT_BRANDING.branding_background_color,
      branding_logo_url: orgSettings?.branding_logo_url || DEFAULT_BRANDING.branding_logo_url,
    };

    return {
      settings,
      organisation: {
        bedrijfsnaam: organisation.bedrijfsnaam || DEFAULT_ORG_INFO.bedrijfsnaam,
        email: organisation.email || DEFAULT_ORG_INFO.email,
        telefoon: organisation.telefoon || DEFAULT_ORG_INFO.telefoon,
      },
    };
  } catch (error) {
    console.error('[Complete Profile] Error in fetchOrganizationBranding:', error);
    return {
      settings: DEFAULT_BRANDING,
      organisation: DEFAULT_ORG_INFO,
    };
  }
}

export default async function CompleteProfilePage({ searchParams }: PageProps) {
  const { token } = await searchParams;

  if (!token) {
    return (
      <PublicPageLayout
        settings={DEFAULT_BRANDING}
        organisation={DEFAULT_ORG_INFO}
        maxWidth="max-w-md"
      >
        <div className="p-8 text-center">
          <h1 className="mb-4 text-2xl font-bold text-gray-900">Link ongeldig</h1>
          <p className="text-gray-600">
            Deze link is niet geldig. Controleer of u de volledige link heeft gebruikt.
          </p>
        </div>
      </PublicPageLayout>
    );
  }

  // Initialize Supabase admin client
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

  // Step 1: Validate token
  const { data: tokenData, error: tokenError } = await supabase
    .from('booking_completion_tokens')
    .select('id, booking_id, expires_at, used_at')
    .eq('token', token)
    .single();

  // Helper function to render error page with branding
  const renderErrorPage = async (
    title: string,
    message: string,
    bookingId: string | null = null,
  ) => {
    let organisationId: string | null = null;

    // Try to get organisation_id from booking if bookingId is available
    if (bookingId) {
      const { data: booking } = await supabase
        .from('bookings')
        .select('organisation_id')
        .eq('id', bookingId)
        .maybeSingle();

      if (booking?.organisation_id) {
        organisationId = booking.organisation_id;
      }
    }

    const { settings, organisation } = await fetchOrganizationBranding(supabase, organisationId);

    return (
      <PublicPageLayout settings={settings} organisation={organisation} maxWidth="max-w-2xl">
        <div className="flex flex-col items-center justify-center px-8 py-12 text-center">
          <h1 className="mb-4 text-2xl font-bold text-gray-900">{title}</h1>
          <p className="mb-6 text-gray-600">{message}</p>
        </div>
      </PublicPageLayout>
    );
  };

  if (tokenError || !tokenData) {
    return await renderErrorPage(
      'Link niet meer geldig',
      'Deze link is niet meer geldig of bestaat niet.',
    );
  }

  // Step 2: Check if token is expired
  if (tokenData.expires_at && new Date(tokenData.expires_at) < new Date()) {
    return await renderErrorPage(
      'Link verlopen',
      'Deze link is verlopen. Neem contact op met uw reisorganisatie voor een nieuwe link.',
      tokenData.booking_id,
    );
  }

  // Step 3: Check if token is already used
  if (tokenData.used_at) {
    return await renderErrorPage(
      'Link al gebruikt',
      'Deze link is al gebruikt. Als u uw gegevens wilt aanpassen, neem dan contact op met uw reisorganisatie.',
      tokenData.booking_id,
    );
  }

  // Step 4: Fetch booking with related data
  const { data: booking, error: bookingError } = await supabase
    .from('bookings')
    .select(
      `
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
    `,
    )
    .eq('id', tokenData.booking_id)
    .single();

  if (bookingError || !booking) {
    console.error('[Complete Profile] Error fetching booking:', {
      error: bookingError,
      message: bookingError?.message,
      details: bookingError?.details,
      hint: bookingError?.hint,
      code: bookingError?.code,
    });
    return await renderErrorPage(
      'Fout opgetreden',
      'Er is een fout opgetreden bij het ophalen van de boeking. Probeer het later opnieuw.',
      tokenData.booking_id,
    );
  }

  // Get main booker
  const mainBooker = booking.booking_pilgrims?.find((p: any) => p.type === 'main');

  if (!mainBooker) {
    return await renderErrorPage(
      'Gegevens niet gevonden',
      'De hoofdboeker gegevens konden niet worden gevonden.',
      booking.id,
    );
  }

  // Step 4.5: "Soft Reset" - Check if this is a fresh session
  // We use passport number as the indicator for a "seriously edited" profile.
  // Users typically fill in passport details last, so if it's empty, they haven't
  // reached the room selection section yet. In that case, mask preferred_roomtype to null.
  const isFreshSession = !mainBooker.paspoortnummer || mainBooker.paspoortnummer.trim() === '';

  if (isFreshSession && booking.booking_pilgrims) {
    // Soft reset: Clear preferred_roomtype for all pilgrims
    // This ensures users must actively choose their room assignment
    // Only when passport number is filled will we show their saved room preferences
    booking.booking_pilgrims = booking.booking_pilgrims.map((pilgrim: any) => ({
      ...pilgrim,
      preferred_roomtype: null,
    }));
  }

  // Step 5: Get organisation with contact details
  const { data: organisation, error: orgError } = await supabase
    .from('organisaties')
    .select('id, bedrijfsnaam, adres, postcode, plaats, telefoon, email')
    .eq('id', booking.organisation_id)
    .single();

  if (orgError || !organisation) {
    console.error('[Complete Profile] Organisation not found:', orgError);
    return await renderErrorPage(
      'Fout opgetreden',
      'Organisatie gegevens konden niet worden opgehaald.',
      booking.id,
    );
  }

  // Step 6: Fetch organization booking settings for styling
  const { data: orgSettings, error: settingsError } = await supabase
    .from('organization_booking_settings')
    .select(
      `
      branding_primary_color,
      branding_button_color,
      branding_background_color,
      branding_header_background_color,
      branding_logo_url,
      branding_secondary_color
    `,
    )
    .eq('organisatie_id', booking.organisation_id)
    .maybeSingle();

  if (settingsError) {
    console.error('[Complete Profile] Error fetching settings:', settingsError);
  }

  const primaryColor = orgSettings?.branding_primary_color || '#000000';
  const buttonColor = orgSettings?.branding_button_color || primaryColor;
  const backgroundColor = orgSettings?.branding_background_color || '#f3f4f6';
  const headerBackgroundColor = orgSettings?.branding_header_background_color || '#000000';
  const logoUrl = orgSettings?.branding_logo_url || null;
  const secondaryColor = orgSettings?.branding_secondary_color || '#ffffff';

  const settings = {
    primaryColor,
    buttonColor,
    backgroundColor,
    headerBackgroundColor,
    logoUrl,
    secondaryColor,
  };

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
      <CompleteProfileForm
        booking={booking as any}
        token={token}
        settings={settings}
        organisation={organisation}
      />
    </PublicPageLayout>
  );
}
