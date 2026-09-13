import { cache } from 'react';
import { Roboto } from 'next/font/google';
import Link from 'next/link';

import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { buildBookingPageTitle } from '@/lib/utils/booking-page-title';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';
import BookingNotFound from '@/components/public/BookingNotFound';
import PublicPageLayout from '@/components/public/PublicPageLayout';

import type { Metadata } from 'next';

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
  organization_id: string;
  trip_id: string;
}

interface TripRecord {
  id: string;
  slug: string;
  trip_name: string;
  organization_id: string;
}

interface OrganizationRecord {
  id: string;
  company_name: string;
  email: string | null;
  phone: string | null;
  slug: string | null;
}

export interface OrgSettingsRecord {
  branding_header_background_color: string | null;
  branding_logo_url: string | null;
  branding_secondary_color: string | null;
  branding_background_color: string | null;
  branding_button_color: string | null;
}

function buildReturnLink(organization: OrganizationRecord, tripSlug: string): string {
  const orgSlug = organization.slug || organization.company_name.toLowerCase().replace(/\s+/g, '-');
  return `/book/${orgSlug}/${tripSlug || 'trip'}`;
}

const DEFAULT_BRANDING_VALUES = {
  headerBackgroundColor: '#F9F4E8',
  secondaryColor: '#ffffff',
  backgroundColor: '#f3f4f6',
};

export function extractBranding(orgSettings: OrgSettingsRecord | null) {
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

async function loadBookingData(bookingId: string) {
  const supabase = getSupabaseAdmin();

  const { data: booking } = await supabase
    .from('bookings')
    .select('id, organization_id, trip_id')
    .eq('id', bookingId)
    .maybeSingle();

  if (!booking) {
    return null;
  }

  const [tripResult, orgResult, settingsResult] = await Promise.all([
    supabase
      .from('trips')
      .select('id, slug, trip_name, organization_id')
      .eq('id', booking.trip_id)
      .maybeSingle(),
    supabase
      .from('organizations')
      .select('id, company_name, email, phone, slug')
      .eq('id', booking.organization_id)
      .maybeSingle(),
    supabase
      .from('organization_booking_settings')
      .select(
        'branding_header_background_color, branding_logo_url, branding_secondary_color, branding_background_color, branding_button_color',
      )
      .eq('organization_id', booking.organization_id)
      .maybeSingle(),
  ]);

  if (!tripResult.data || !orgResult.data) {
    return null;
  }

  return {
    booking: booking as BookingRecord,
    trip: tripResult.data as TripRecord,
    organization: orgResult.data as OrganizationRecord,
    orgSettings: (settingsResult.data as OrgSettingsRecord) || null,
  };
}

// Read-only, so generateMetadata and the page body can share one lookup;
// React's cache() keeps it to a single set of queries per request.
const fetchBookingData = cache(loadBookingData);

// A missing or unknown booking renders BookingNotFound; empty metadata there
// keeps the root layout's "Rihlaah" title instead of a half-built one.
export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const bookingId = (await searchParams).booking_id;

  if (!bookingId) {
    return {};
  }

  const data = await fetchBookingData(bookingId);
  const title = buildBookingPageTitle(data?.trip.trip_name, data?.organization.company_name);
  return title ? { title } : {};
}

export default async function BookingCancelPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const bookingId = params.booking_id;

  if (!bookingId) {
    return <BookingNotFound organization={DEFAULT_ORG_INFO} branding={DEFAULT_BRANDING} />;
  }

  const data = await fetchBookingData(bookingId);

  if (!data) {
    return <BookingNotFound organization={DEFAULT_ORG_INFO} branding={DEFAULT_BRANDING} />;
  }

  const { organization, trip, orgSettings } = data;
  const branding = extractBranding(orgSettings);
  const returnLink = buildReturnLink(organization, trip.slug);
  const organizationEmail = organization.email || '[organization.mail]';
  const organizationPhone = organization.phone || '[organization.phone]';

  return (
    <div className={roboto.className}>
      <PublicPageLayout
        settings={{
          branding_primary_color: branding.buttonColor,
          branding_header_background_color: branding.headerBackgroundColor,
          branding_background_color: branding.backgroundColor,
          branding_logo_url: branding.logoUrl,
        }}
        organization={{
          company_name: organization.company_name || '',
          email: organization.email || null,
          phone: organization.phone || null,
        }}
        maxWidth="max-w-2xl"
      >
        <CancelContent
          organizationEmail={organizationEmail}
          organizationPhone={organizationPhone}
          returnLink={returnLink}
          secondaryColor={branding.secondaryColor}
          backgroundColor={branding.backgroundColor}
        />
      </PublicPageLayout>
    </div>
  );
}

interface CancelContentProps {
  organizationEmail: string;
  organizationPhone: string;
  returnLink: string;
  secondaryColor: string;
  backgroundColor: string;
}

function CancelContent({
  organizationEmail,
  organizationPhone,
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
          <a href={`mailto:${organizationEmail}`} className="underline">
            {organizationEmail}
          </a>{' '}
          of bellen op{' '}
          <a href={`tel:${organizationPhone}`} className="underline">
            {organizationPhone}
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
