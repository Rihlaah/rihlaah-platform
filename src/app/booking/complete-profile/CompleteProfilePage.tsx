import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';
import PublicPageLayout from '@/components/public/PublicPageLayout';

import CompleteProfileForm from './CompleteProfileForm';

interface PageProps {
  searchParams: Promise<{ token?: string }>;
}

interface OrgSettingsRecord {
  branding_primary_color: string | null;
  branding_button_color: string | null;
  branding_background_color: string | null;
  branding_header_background_color: string | null;
  branding_logo_url: string | null;
  branding_secondary_color: string | null;
}

interface OrganisationRecord {
  id: string;
  bedrijfsnaam: string;
  adres: string | null;
  postcode: string | null;
  plaats: string | null;
  telefoon: string | null;
  email: string | null;
}

interface TokenRecord {
  id: string;
  booking_id: string;
  expires_at: string | null;
  used_at: string | null;
}

interface BookingPilgrim {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  type: string;
  paspoortnummer: string | null;
  preferred_roomtype: string | null;
  [key: string]: unknown;
}

interface RoomSelectionItem {
  room_type_count_id?: string;
  room_type?: string;
  room_type_label?: string;
  quantity?: number;
  [key: string]: unknown;
}

interface BookingRecord {
  id: string;
  booking_number: string;
  total_amount: number;
  deposit_amount: number | null;
  payment_status: string;
  booking_status: string;
  organisation_id: string;
  room_selection: RoomSelectionItem[] | null;
  trip: {
    id: string;
    reisnaam: string | null;
    startdatum: string | null;
    einddatum: string | null;
  } | null;
  booking_pilgrims: BookingPilgrim[] | null;
}

function resolveColor(value: string | null | undefined, fallback: string): string {
  return value || fallback;
}

function extractBranding(orgSettings: OrgSettingsRecord | null) {
  const primaryColor = resolveColor(orgSettings?.branding_primary_color, '#000000');

  return {
    primaryColor,
    buttonColor: resolveColor(orgSettings?.branding_button_color, primaryColor),
    backgroundColor: resolveColor(orgSettings?.branding_background_color, '#f3f4f6'),
    headerBackgroundColor: resolveColor(orgSettings?.branding_header_background_color, '#000000'),
    logoUrl: orgSettings?.branding_logo_url ?? null,
    secondaryColor: resolveColor(orgSettings?.branding_secondary_color, '#ffffff'),
  };
}

function resolvePrimaryColor(orgSettings: OrgSettingsRecord | null): string {
  return (
    orgSettings?.branding_button_color ||
    orgSettings?.branding_primary_color ||
    DEFAULT_BRANDING.branding_primary_color
  );
}

function buildSettingsFromOrgRecord(orgSettings: OrgSettingsRecord | null) {
  return {
    branding_primary_color: resolvePrimaryColor(orgSettings),
    branding_header_background_color:
      orgSettings?.branding_header_background_color ||
      DEFAULT_BRANDING.branding_header_background_color,
    branding_background_color:
      orgSettings?.branding_background_color || DEFAULT_BRANDING.branding_background_color,
    branding_logo_url: orgSettings?.branding_logo_url || DEFAULT_BRANDING.branding_logo_url,
  };
}

function buildOrgInfoFromRecord(orgData: {
  bedrijfsnaam: string;
  email: string | null;
  telefoon: string | null;
}) {
  return {
    bedrijfsnaam: orgData.bedrijfsnaam || DEFAULT_ORG_INFO.bedrijfsnaam,
    email: orgData.email || DEFAULT_ORG_INFO.email,
    telefoon: orgData.telefoon || DEFAULT_ORG_INFO.telefoon,
  };
}

async function fetchBrandingForOrganisation(organisationId: string | null) {
  if (!organisationId) {
    return { settings: DEFAULT_BRANDING, organisation: DEFAULT_ORG_INFO };
  }

  const supabase = getSupabaseAdmin();

  const [orgResult, settingsResult] = await Promise.all([
    supabase
      .from('organisaties')
      .select('id, bedrijfsnaam, email, telefoon')
      .eq('id', organisationId)
      .maybeSingle(),
    supabase
      .from('organization_booking_settings')
      .select(
        'branding_primary_color, branding_button_color, branding_background_color, branding_header_background_color, branding_logo_url, branding_secondary_color',
      )
      .eq('organisatie_id', organisationId)
      .maybeSingle(),
  ]);

  if (!orgResult.data) {
    return { settings: DEFAULT_BRANDING, organisation: DEFAULT_ORG_INFO };
  }

  const orgSettings = settingsResult.data as OrgSettingsRecord | null;

  return {
    settings: buildSettingsFromOrgRecord(orgSettings),
    organisation: buildOrgInfoFromRecord(orgResult.data),
  };
}

function ErrorPage({ title, message }: { title: string; message: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-8 py-12 text-center">
      <h1 className="mb-4 text-2xl font-bold text-gray-900">{title}</h1>
      <p className="mb-6 text-gray-600">{message}</p>
    </div>
  );
}

async function renderErrorPage(title: string, message: string, bookingId: string | null = null) {
  let organisationId: string | null = null;

  if (bookingId) {
    const supabase = getSupabaseAdmin();
    const { data: booking } = await supabase
      .from('bookings')
      .select('organisation_id')
      .eq('id', bookingId)
      .maybeSingle();

    if (booking?.organisation_id) {
      organisationId = booking.organisation_id;
    }
  }

  const { settings, organisation } = await fetchBrandingForOrganisation(organisationId);

  return (
    <PublicPageLayout settings={settings} organisation={organisation} maxWidth="max-w-2xl">
      <ErrorPage title={title} message={message} />
    </PublicPageLayout>
  );
}

async function validateToken(token: string): Promise<TokenRecord | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('booking_completion_tokens')
    .select('id, booking_id, expires_at, used_at')
    .eq('token', token)
    .single();

  if (error || !data) {
    return null;
  }

  return data as TokenRecord;
}

function isTokenExpired(tokenData: TokenRecord): boolean {
  return !!tokenData.expires_at && new Date(tokenData.expires_at) < new Date();
}

async function fetchBookingWithPilgrims(bookingId: string): Promise<BookingRecord | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('bookings')
    .select(
      `id, booking_number, total_amount, deposit_amount, payment_status, booking_status, organisation_id, room_selection,
      trip:trips!left(id, reisnaam, startdatum, einddatum),
      booking_pilgrims(id, first_name, last_name, email, type, birthdate, gender, phone, address, postal_code, city, country, person_type_label, preferred_roomtype, noodcontact_naam, noodcontact_mobiel, noodcontact_relatie, paspoort_document_url, nationaliteit, paspoortnummer, paspoort_vervaldatum, medische_aandoeningen, rolstoel)`,
    )
    .eq('id', bookingId)
    .single();

  if (error || !data) {
    return null;
  }

  return data as unknown as BookingRecord;
}

function applySoftReset(booking: BookingRecord): BookingRecord {
  const mainBooker = booking.booking_pilgrims?.find((pilgrim) => pilgrim.type === 'main');

  if (!mainBooker) {
    return booking;
  }

  const isFreshSession = !mainBooker.paspoortnummer || mainBooker.paspoortnummer.trim() === '';

  if (isFreshSession && booking.booking_pilgrims) {
    return {
      ...booking,
      booking_pilgrims: booking.booking_pilgrims.map((pilgrim) => ({
        ...pilgrim,
        preferred_roomtype: null,
      })),
    };
  }

  return booking;
}

function renderMissingTokenPage() {
  return (
    <PublicPageLayout
      settings={DEFAULT_BRANDING}
      organisation={DEFAULT_ORG_INFO}
      maxWidth="max-w-md"
    >
      <ErrorPage
        title="Link ongeldig"
        message="Deze link is niet geldig. Controleer of u de volledige link heeft gebruikt."
      />
    </PublicPageLayout>
  );
}

async function validateTokenGuards(tokenData: TokenRecord) {
  if (isTokenExpired(tokenData)) {
    return renderErrorPage(
      'Link verlopen',
      'Deze link is verlopen. Neem contact op met uw reisorganisatie voor een nieuwe link.',
      tokenData.booking_id,
    );
  }

  if (tokenData.used_at) {
    return renderErrorPage(
      'Link al gebruikt',
      'Deze link is al gebruikt. Als u uw gegevens wilt aanpassen, neem dan contact op met uw reisorganisatie.',
      tokenData.booking_id,
    );
  }

  return null;
}

async function fetchAndValidateBooking(tokenData: TokenRecord) {
  const booking = await fetchBookingWithPilgrims(tokenData.booking_id);

  if (!booking) {
    return {
      error: await renderErrorPage(
        'Fout opgetreden',
        'Er is een fout opgetreden bij het ophalen van de boeking. Probeer het later opnieuw.',
        tokenData.booking_id,
      ),
    };
  }

  const mainBooker = booking.booking_pilgrims?.find((pilgrim) => pilgrim.type === 'main');

  if (!mainBooker) {
    return {
      error: await renderErrorPage(
        'Gegevens niet gevonden',
        'De hoofdboeker gegevens konden niet worden gevonden.',
        booking.id,
      ),
    };
  }

  return { booking };
}

export default async function CompleteProfilePage({ searchParams }: PageProps) {
  const { token } = await searchParams;

  if (!token) {
    return renderMissingTokenPage();
  }

  const tokenData = await validateToken(token);

  if (!tokenData) {
    return renderErrorPage(
      'Link niet meer geldig',
      'Deze link is niet meer geldig of bestaat niet.',
    );
  }

  const tokenError = await validateTokenGuards(tokenData);

  if (tokenError) {
    return tokenError;
  }

  const result = await fetchAndValidateBooking(tokenData);

  if ('error' in result) {
    return result.error;
  }

  const resetBooking = applySoftReset(result.booking);

  return renderProfileForm(resetBooking, token);
}

async function fetchOrgAndSettings(organisationId: string) {
  const supabase = getSupabaseAdmin();

  return Promise.all([
    supabase
      .from('organisaties')
      .select('id, bedrijfsnaam, adres, postcode, plaats, telefoon, email')
      .eq('id', organisationId)
      .single(),
    supabase
      .from('organization_booking_settings')
      .select(
        'branding_primary_color, branding_button_color, branding_background_color, branding_header_background_color, branding_logo_url, branding_secondary_color',
      )
      .eq('organisatie_id', organisationId)
      .maybeSingle(),
  ]);
}

async function renderProfileForm(booking: BookingRecord, token: string) {
  const [orgResult, settingsResult] = await fetchOrgAndSettings(booking.organisation_id);

  if (!orgResult.data) {
    return renderErrorPage(
      'Fout opgetreden',
      'Organisatie gegevens konden niet worden opgehaald.',
      booking.id,
    );
  }

  const organisation = orgResult.data as OrganisationRecord;
  const orgSettings = settingsResult.data as OrgSettingsRecord | null;
  const branding = extractBranding(orgSettings);

  return (
    <PublicPageLayout
      settings={{
        branding_primary_color: branding.buttonColor,
        branding_header_background_color: branding.headerBackgroundColor,
        branding_background_color: branding.backgroundColor,
        branding_logo_url: branding.logoUrl,
      }}
      organisation={{
        bedrijfsnaam: organisation.bedrijfsnaam || '',
        email: organisation.email || null,
        telefoon: organisation.telefoon || null,
      }}
      maxWidth="max-w-3xl"
    >
      {}
      <CompleteProfileForm
        booking={booking as Parameters<typeof CompleteProfileForm>[0]['booking']}
        token={token}
        settings={branding}
        organisation={organisation}
      />
    </PublicPageLayout>
  );
}
