import Image from 'next/image';

import { scopeExtrasToPersons } from '@/lib/booking-extras/partial-extras';
import { fetchPersonTypesForTrip } from '@/lib/repositories/person-type-settings-repository';
import { BookingTokenError } from '@/lib/services/booking/booking-errors';
import { fetchBookingExtrasAssignment } from '@/lib/services/booking/booking-extras-service';
import { scopeBookingToToken } from '@/lib/services/booking/complete-profile-scope';
import { fetchCompletionSpokenLanguages } from '@/lib/services/booking/completion-spoken-languages';
import { fetchCompletionTokenScope } from '@/lib/services/booking/completion-token-scope';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { type PersonTypeConfig, resolvePersonTypes } from '@/lib/types/person-type';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';
import PublicPageLayout from '@/components/public/PublicPageLayout';

import CompleteProfileForm from './CompleteProfileForm';
import { SpokenLanguagesOptionsProvider } from './SpokenLanguagesOptions';

import type { BookedExtraAssignment } from '@/lib/booking-extras/extras-assignment';
import type { CompletionTokenScope } from '@/lib/services/booking/completion-token-scope';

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

interface OrganizationRecord {
  id: string;
  company_name: string;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  phone: string | null;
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
  passport_number: string | null;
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
  organization_id: string;
  version?: number | null;
  main_booker_context?: BookingPilgrim | null;
  room_selection: RoomSelectionItem[] | null;
  person_types_snapshot: unknown;
  trip: {
    id: string;
    trip_name: string | null;
    start_date: string | null;
    end_date: string | null;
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
  company_name: string;
  email: string | null;
  phone: string | null;
}) {
  return {
    company_name: orgData.company_name || DEFAULT_ORG_INFO.company_name,
    email: orgData.email || DEFAULT_ORG_INFO.email,
    phone: orgData.phone || DEFAULT_ORG_INFO.phone,
  };
}

async function fetchBrandingForOrganization(organizationId: string | null) {
  if (!organizationId) {
    return { settings: DEFAULT_BRANDING, organization: DEFAULT_ORG_INFO };
  }

  const supabase = getSupabaseAdmin();

  const [orgResult, settingsResult] = await Promise.all([
    supabase
      .from('organizations')
      .select('id, company_name, email, phone')
      .eq('id', organizationId)
      .maybeSingle(),
    supabase
      .from('organization_booking_settings')
      .select(
        'branding_primary_color, branding_button_color, branding_background_color, branding_header_background_color, branding_logo_url, branding_secondary_color',
      )
      .eq('organization_id', organizationId)
      .maybeSingle(),
  ]);

  if (!orgResult.data) {
    return { settings: DEFAULT_BRANDING, organization: DEFAULT_ORG_INFO };
  }

  const orgSettings = settingsResult.data as OrgSettingsRecord | null;

  return {
    settings: buildSettingsFromOrgRecord(orgSettings),
    organization: buildOrgInfoFromRecord(orgResult.data),
  };
}

function ErrorPage({ title, message }: { title: string; message: string }) {
  return (
    <div className="flex flex-col items-center px-4 py-8 text-center md:py-12">
      <h1 className="mb-4 text-3xl font-bold text-gray-900 md:mb-6 md:text-5xl">{title}</h1>
      <p className="mx-auto mb-8 max-w-xl text-lg leading-relaxed text-gray-600">{message}</p>
      <div className="relative h-64 w-full max-w-md md:h-80">
        <Image
          src="/illustrations/404-PageNotFound.png"
          alt={title}
          fill
          className="object-contain"
          priority
        />
      </div>
    </div>
  );
}

async function renderErrorPage(title: string, message: string, bookingId: string | null = null) {
  let organizationId: string | null = null;

  if (bookingId) {
    const supabase = getSupabaseAdmin();
    const { data: booking } = await supabase
      .from('bookings')
      .select('organization_id')
      .eq('id', bookingId)
      .maybeSingle();

    if (booking?.organization_id) {
      organizationId = booking.organization_id;
    }
  }

  const { settings, organization } = await fetchBrandingForOrganization(organizationId);

  return (
    <PublicPageLayout
      settings={settings}
      organization={organization}
      maxWidth="max-w-3xl"
      useWhiteCard={true}
    >
      <ErrorPage title={title} message={message} />
    </PublicPageLayout>
  );
}

interface TokenWithBooking {
  token: TokenRecord;
  booking: BookingRecord;
}

async function fetchTokenWithBooking(token: string): Promise<TokenWithBooking | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('booking_completion_tokens')
    .select(
      `id, booking_id, expires_at, used_at,
      bookings!inner(
        id, booking_number, total_amount, deposit_amount, payment_status, booking_status, organization_id, version, room_selection, person_types_snapshot,
        trip:trips!left(id, trip_name, start_date, end_date),
        booking_pilgrims(id, pilgrim_id, first_name, last_name, email, type, birthdate, gender, phone, address, postal_code, city, country, person_type_label, preferred_roomtype, emergency_contact_name, emergency_contact_mobile, emergency_contact_relationship, passport_document_url, passport_photo_url, nationality, passport_number, passport_expiry_date, medical_conditions, wheelchair, spoken_languages)
      )`,
    )
    .eq('token', token)
    .single();

  if (error || !data) {
    return null;
  }

  const booking = data.bookings as unknown as BookingRecord | null;
  if (!booking) {
    return null;
  }

  await attachPilgrimCountryCodes(booking);

  return {
    token: {
      id: data.id,
      booking_id: data.booking_id,
      expires_at: data.expires_at,
      used_at: data.used_at,
    },
    booking,
  };
}

async function attachPilgrimCountryCodes(booking: BookingRecord): Promise<void> {
  const pilgrimIds = (booking.booking_pilgrims ?? [])
    .map((bp) => bp.pilgrim_id as string | null)
    .filter((id): id is string => !!id);

  if (pilgrimIds.length === 0) {
    return;
  }

  const supabase = getSupabaseAdmin();
  const { data: pilgrimRows } = await supabase
    .from('pilgrims')
    .select('id, country_code')
    .in('id', pilgrimIds);

  const codeById = new Map<string, string | null>();
  (pilgrimRows ?? []).forEach((row) => {
    codeById.set(row.id as string, (row.country_code as string | null) ?? null);
  });

  (booking.booking_pilgrims ?? []).forEach((bp) => {
    const pid = bp.pilgrim_id as string | null;
    bp.country_code = pid ? (codeById.get(pid) ?? null) : null;
  });
}

function isTokenExpired(tokenData: TokenRecord): boolean {
  return !!tokenData.expires_at && new Date(tokenData.expires_at) < new Date();
}

function applySoftReset(booking: BookingRecord): BookingRecord {
  const mainBooker = booking.booking_pilgrims?.find((pilgrim) => pilgrim.type === 'main');

  if (!mainBooker) {
    return booking;
  }

  const isFreshSession = !mainBooker.passport_number || mainBooker.passport_number.trim() === '';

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
      organization={DEFAULT_ORG_INFO}
      maxWidth="max-w-3xl"
      useWhiteCard={true}
    >
      <ErrorPage
        title="Link niet meer geldig"
        message="Deze link is niet meer geldig of bestaat niet."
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

async function validateBookingMainBooker(booking: BookingRecord) {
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

  const tokenWithBooking = await fetchTokenWithBooking(token);

  if (!tokenWithBooking) {
    return renderErrorPage(
      'Link niet meer geldig',
      'Deze link is niet meer geldig of bestaat niet.',
    );
  }

  const tokenError = await validateTokenGuards(tokenWithBooking.token);

  if (tokenError) {
    return tokenError;
  }

  const result = await validateBookingMainBooker(tokenWithBooking.booking);

  if ('error' in result) {
    return result.error;
  }

  const scope = await resolveScope(token);

  if ('error' in scope) {
    return scope.error;
  }

  // A partial link must not reset room choices of persons who are already complete.
  const booking = scope.value.isPartial ? result.booking : applySoftReset(result.booking);

  return renderProfileForm({ booking, token, scope: scope.value });
}

async function resolveScope(token: string) {
  try {
    return { value: await fetchCompletionTokenScope(token) };
  } catch (error) {
    if (error instanceof BookingTokenError) {
      return {
        error: await renderErrorPage(
          'Link niet meer geldig',
          'Deze link is niet meer geldig of bestaat niet.',
        ),
      };
    }
    console.error('[complete-profile] could not resolve the persons of the link', error);
    return {
      error: await renderErrorPage('Fout opgetreden', 'De gegevens konden niet worden opgehaald.'),
    };
  }
}

/**
 * Prefers the booking's own `person_types_snapshot` (set at booking time) so
 * a completed booking keeps pricing an organizer later reconfigures for new
 * bookings; falls back to the trip's live config when no snapshot exists
 * (legacy bookings created before this column was backfilled).
 */
async function resolveBookingPersonTypes(booking: BookingRecord): Promise<PersonTypeConfig[]> {
  if (booking.person_types_snapshot) {
    return resolvePersonTypes(booking.person_types_snapshot, null);
  }
  const supabase = getSupabaseAdmin();
  return fetchPersonTypesForTrip(supabase, booking.organization_id, booking.trip?.id ?? '');
}

async function fetchOrgAndSettings(organizationId: string) {
  const supabase = getSupabaseAdmin();

  return Promise.all([
    supabase
      .from('organizations')
      .select('id, company_name, address, postal_code, city, phone, email')
      .eq('id', organizationId)
      .single(),
    supabase
      .from('organization_booking_settings')
      .select(
        'branding_primary_color, branding_button_color, branding_background_color, branding_header_background_color, branding_logo_url, branding_secondary_color',
      )
      .eq('organization_id', organizationId)
      .maybeSingle(),
  ]);
}

/**
 * Booked extras the main booker has to assign (card #612). Only the token
 * holder's flow renders this page, so no extra role check is needed. A read
 * failure must not lock the booker out of the form: the final completion RPC
 * still refuses unassigned extras on its own.
 */
async function loadBookedExtras(
  booking: BookingRecord,
  token: string,
  scope: CompletionTokenScope,
) {
  try {
    const extras = await fetchBookingExtrasAssignment({ bookingId: booking.id, token });
    return scope.isPartial ? scopeExtrasToPersons(extras, scope.bookingPilgrimIds) : extras;
  } catch (error) {
    console.error('[complete-profile] could not load booked extras', error);
    return [] as BookedExtraAssignment[];
  }
}

interface RenderFormInput {
  booking: BookingRecord;
  token: string;
  scope: CompletionTokenScope;
}

async function renderProfileForm({ booking: fullBooking, token, scope }: RenderFormInput) {
  const [[orgResult, settingsResult], personTypes, extras, spokenLanguages] = await Promise.all([
    fetchOrgAndSettings(fullBooking.organization_id),
    resolveBookingPersonTypes(fullBooking),
    loadBookedExtras(fullBooking, token, scope),
    fetchCompletionSpokenLanguages(token),
  ]);
  const booking = scope.isPartial
    ? scopeBookingToToken(fullBooking, scope, personTypes)
    : fullBooking;

  if (!orgResult.data) {
    return renderErrorPage(
      'Fout opgetreden',
      'Organisatiegegevens konden niet worden opgehaald.',
      booking.id,
    );
  }

  const organization = orgResult.data as OrganizationRecord;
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
      organization={{
        company_name: organization.company_name || '',
        email: organization.email || null,
        phone: organization.phone || null,
      }}
      maxWidth="max-w-3xl"
    >
      {}
      <SpokenLanguagesOptionsProvider options={spokenLanguages}>
        <CompleteProfileForm
          booking={booking as Parameters<typeof CompleteProfileForm>[0]['booking']}
          token={token}
          settings={branding}
          organization={organization}
          personTypes={personTypes}
          extras={extras}
          isPartial={scope.isPartial}
        />
      </SpokenLanguagesOptionsProvider>{' '}
    </PublicPageLayout>
  );
}
