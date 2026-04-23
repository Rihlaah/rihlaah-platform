import { Roboto } from 'next/font/google';
import Link from 'next/link';

import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';
import BookingNotFound from '@/components/public/BookingNotFound';
import PublicPageLayout from '@/components/public/PublicPageLayout';

const roboto = Roboto({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
});

interface PageProps {
  searchParams: Promise<{
    booking_id?: string;
  }>;
}

interface BookingRecord {
  id: string;
  organisation_id: string;
  trip_id: string;
}

interface TripRecord {
  id: string;
  slug: string;
  organisatie_id: string;
}

interface OrganisationRecord {
  id: string;
  bedrijfsnaam: string;
  email: string | null;
  telefoon: string | null;
  slug: string | null;
}

interface OrgSettingsRecord {
  branding_header_background_color: string | null;
  branding_logo_url: string | null;
  branding_secondary_color: string | null;
  branding_background_color: string | null;
  branding_button_color: string | null;
}

function buildReturnLink(organisation: OrganisationRecord, tripSlug: string): string {
  const orgSlug = organisation.slug || organisation.bedrijfsnaam.toLowerCase().replace(/\s+/g, '-');
  return `/book/${orgSlug}/${tripSlug || 'trip'}`;
}

const DEFAULT_BRANDING_VALUES = {
  headerBackgroundColor: '#F9F4E8',
  secondaryColor: '#ffffff',
  backgroundColor: '#f3f4f6',
};

function extractBranding(orgSettings: OrgSettingsRecord | null) {
  if (!orgSettings) {
    return {
      ...DEFAULT_BRANDING_VALUES,
      logoUrl: null,
      buttonColor: null,
    };
  }

  return {
    headerBackgroundColor:
      orgSettings.branding_header_background_color || DEFAULT_BRANDING_VALUES.headerBackgroundColor,
    logoUrl: orgSettings.branding_logo_url || null,
    secondaryColor: orgSettings.branding_secondary_color || DEFAULT_BRANDING_VALUES.secondaryColor,
    backgroundColor:
      orgSettings.branding_background_color || DEFAULT_BRANDING_VALUES.backgroundColor,
    buttonColor: orgSettings.branding_button_color || null,
  };
}

async function fetchBookingData(bookingId: string) {
  const supabase = getSupabaseAdmin();

  const { data: booking } = await supabase
    .from('bookings')
    .select('id, organisation_id, trip_id')
    .eq('id', bookingId)
    .maybeSingle();

  if (!booking) {
    return null;
  }

  const [tripResult, orgResult, settingsResult] = await Promise.all([
    supabase
      .from('trips')
      .select('id, slug, organisatie_id')
      .eq('id', booking.trip_id)
      .maybeSingle(),
    supabase
      .from('organisaties')
      .select('id, bedrijfsnaam, email, telefoon, slug')
      .eq('id', booking.organisation_id)
      .maybeSingle(),
    supabase
      .from('organization_booking_settings')
      .select(
        'branding_header_background_color, branding_logo_url, branding_secondary_color, branding_background_color, branding_button_color',
      )
      .eq('organisatie_id', booking.organisation_id)
      .maybeSingle(),
  ]);

  if (!tripResult.data || !orgResult.data) {
    return null;
  }

  return {
    booking: booking as BookingRecord,
    trip: tripResult.data as TripRecord,
    organisation: orgResult.data as OrganisationRecord,
    orgSettings: (settingsResult.data as OrgSettingsRecord) || null,
  };
}

export default async function BookingCancelPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const bookingId = params.booking_id;

  if (!bookingId) {
    return <BookingNotFound organisation={DEFAULT_ORG_INFO} branding={DEFAULT_BRANDING} />;
  }

  const data = await fetchBookingData(bookingId);

  if (!data) {
    return <BookingNotFound organisation={DEFAULT_ORG_INFO} branding={DEFAULT_BRANDING} />;
  }

  const { organisation, trip, orgSettings } = data;
  const branding = extractBranding(orgSettings);
  const returnLink = buildReturnLink(organisation, trip.slug);
  const organisationEmail = organisation.email || '[organisatie.mail]';
  const organisationPhone = organisation.telefoon || '[organisatie.telefoon]';

  return (
    <div className={roboto.className}>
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
        maxWidth="max-w-2xl"
      >
        <CancelContent
          organisationEmail={organisationEmail}
          organisationPhone={organisationPhone}
          returnLink={returnLink}
          secondaryColor={branding.secondaryColor}
          backgroundColor={branding.backgroundColor}
        />
      </PublicPageLayout>
    </div>
  );
}

interface CancelContentProps {
  organisationEmail: string;
  organisationPhone: string;
  returnLink: string;
  secondaryColor: string;
  backgroundColor: string;
}

function CancelContent({
  organisationEmail,
  organisationPhone,
  returnLink,
  secondaryColor,
  backgroundColor,
}: CancelContentProps) {
  return (
    <div className="p-12 text-center" style={{ backgroundColor: secondaryColor }}>
      <div className="mb-8 rounded-2xl bg-[#FFEEED] p-8">
        <h1 className="mb-4 text-2xl font-bold text-gray-800">Betaling niet gelukt</h1>
        <p className="mb-4 text-gray-700">
          Er is iets misgegaan tijdens het verwerken van uw betaling. Uw boeking is nog niet
          voltooid.
        </p>
        <div className="text-gray-700">
          <p className="mb-2 font-bold">Let op!</p>
          <p>
            Uw plek is <strong>nog niet gegarandeerd</strong> totdat de betaling succesvol is
            afgerond.
          </p>
        </div>
      </div>

      <div className="mb-8 text-gray-600">
        <p>
          Hulp nodig? U kunt ons mailen op{' '}
          <a href={`mailto:${organisationEmail}`} className="underline">
            {organisationEmail}
          </a>{' '}
          of bellen op{' '}
          <a href={`tel:${organisationPhone}`} className="underline">
            {organisationPhone}
          </a>
          . Wij helpen u graag verder.
        </p>
      </div>

      <Link
        href={returnLink}
        className="block w-full rounded-xl border-2 border-gray-800 py-4 text-center text-lg font-bold transition hover:brightness-95"
        style={{ backgroundColor, color: '#000000' }}
      >
        Terug naar reisinformatie
      </Link>
    </div>
  );
}
