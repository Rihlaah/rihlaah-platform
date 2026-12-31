import { cache } from 'react';
import { cookies } from 'next/headers';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';

import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';
import { privateLinkTokenOf } from '@/lib/private-link/link-cookie';
import { privateLinkMetadata } from '@/lib/private-link/private-link-metadata';
import { COMPLETE_PROFILE_LINK } from '@/lib/private-link/private-link-pages';
import { fetchUpgradeStays } from '@/lib/repositories/hotel-stay-repository';
import { BookingTokenError } from '@/lib/services/booking/booking-errors';
import { scopeBookingToToken } from '@/lib/services/booking/complete-profile-scope';
import {
  applySoftReset,
  fetchBookingRoomInventory,
  fetchTokenWithBooking,
  isTokenExpired,
  loadBookedExtras,
  resolveBookingPersonTypes,
} from '@/lib/services/booking/completion-booking';
import { roomOfferOf } from '@/lib/services/booking/completion-room-offer';
import { fetchCompletionSpokenLanguages } from '@/lib/services/booking/completion-spoken-languages';
import { fetchCompletionTokenScope } from '@/lib/services/booking/completion-token-scope';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';
import PublicPageLayout from '@/components/public/PublicPageLayout';

import CompleteProfileForm from './CompleteProfileForm';
import { reloadRoomOfferAction } from './room-offer-action';
import { SpokenLanguagesOptionsProvider } from './SpokenLanguagesOptions';

import type { Translate } from '@/lib/i18n/translate';
import type { CompletionBooking, CompletionToken } from '@/lib/services/booking/completion-booking';
import type { CompletionTokenScope } from '@/lib/services/booking/completion-token-scope';
import type { Metadata } from 'next';

interface PageProps {
  searchParams: Promise<{ link?: string | string[] }>;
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

// Card #703: the sentences of the pages that refuse a link, in the language of the visitor.
type PageErrorKind =
  'invalidLink' | 'expired' | 'used' | 'noMainBooker' | 'loadError' | 'organizationError';

function errorPageContent(translate: Translate, kind: PageErrorKind) {
  return { title: translate(`${kind}.title`), message: translate(`${kind}.message`) };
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

async function renderErrorPage(kind: PageErrorKind, bookingId: string | null = null) {
  const { title, message } = errorPageContent(
    await getTranslations('public.completeProfile.page'),
    kind,
  );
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
      showLanguageSwitcher
    >
      <ErrorPage title={title} message={message} />
    </PublicPageLayout>
  );
}

async function validateTokenGuards(tokenData: CompletionToken) {
  if (isTokenExpired(tokenData)) {
    return renderErrorPage('expired', tokenData.booking_id);
  }

  if (tokenData.used_at) {
    return renderErrorPage('used', tokenData.booking_id);
  }

  return null;
}

async function validateBookingMainBooker(booking: CompletionBooking) {
  const mainBooker = booking.booking_pilgrims?.find((pilgrim) => pilgrim.type === 'main');

  if (!mainBooker) {
    return {
      error: await renderErrorPage('noMainBooker', booking.id),
    };
  }

  return { booking };
}

/** The mailed token: src/proxy.ts moved it from the address into the cookie of this link. */
async function tokenOfLink(searchParams: PageProps['searchParams']): Promise<string | null> {
  const [{ link }, cookieStore] = await Promise.all([searchParams, cookies()]);
  return privateLinkTokenOf(COMPLETE_PROFILE_LINK, link, (name) => cookieStore.get(name)?.value);
}

// The title and the page share one lookup per request.
const findBookingOfLink = cache(fetchTokenWithBooking);

export function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  return privateLinkMetadata(async () => {
    const token = await tokenOfLink(searchParams);
    const opened = token ? await findBookingOfLink(token) : null;
    return opened?.booking.organization_id;
  });
}

export default async function CompleteProfilePage({ searchParams }: PageProps) {
  const token = await tokenOfLink(searchParams);

  if (!token) {
    return renderErrorPage('invalidLink');
  }

  const tokenWithBooking = await findBookingOfLink(token);

  if (!tokenWithBooking) {
    return renderErrorPage('invalidLink');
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
      return { error: await renderErrorPage('invalidLink') };
    }
    console.error('[complete-profile] could not resolve the persons of the link', error);
    return { error: await renderErrorPage('loadError') };
  }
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

interface RenderFormInput {
  booking: CompletionBooking;
  token: string;
  scope: CompletionTokenScope;
}

/** Card #802: read only when the booking holds a hotel upgrade. */
async function loadUpgradeStays(tripId: string | undefined, extras: { category?: string }[]) {
  return tripId && extras.some(isUpgradeExtra) ? fetchUpgradeStays(tripId) : [];
}

/** Card #865: null when the rooms cannot be read; the form never falls back to room types. */
async function loadBookedRooms(bookingId: string) {
  try {
    return await fetchBookingRoomInventory(bookingId);
  } catch (error) {
    console.error('[complete-profile] could not load the booked rooms', error);
    return null;
  }
}

/** Everything the form needs next to the booking; `rooms` is null when unreadable. */
async function loadFormData({ booking, token, scope }: RenderFormInput) {
  const [[orgResult, settingsResult], personTypes, extras, spokenLanguages, rooms] =
    await Promise.all([
      fetchOrgAndSettings(booking.organization_id),
      resolveBookingPersonTypes(booking),
      loadBookedExtras(booking, token, scope),
      fetchCompletionSpokenLanguages(token),
      loadBookedRooms(booking.id),
    ]);
  const upgradeStays = await loadUpgradeStays(booking.trip?.id, extras);
  return {
    orgResult,
    settingsResult,
    personTypes,
    extras,
    spokenLanguages,
    rooms,
    upgradeStays,
  };
}

async function renderProfileForm(input: RenderFormInput) {
  const { booking: fullBooking, token, scope } = input;
  const data = await loadFormData(input);
  const { orgResult, settingsResult, personTypes, extras, spokenLanguages, upgradeStays } = data;
  if (!data.rooms) {
    return renderErrorPage('loadError', fullBooking.id);
  }
  const roomOffer = roomOfferOf({ booking: fullBooking, scope, personTypes, rooms: data.rooms });
  const booking = scope.isPartial
    ? scopeBookingToToken(fullBooking, scope, personTypes)
    : fullBooking;

  if (!orgResult.data) {
    return renderErrorPage('organizationError', booking.id);
  }

  const organization = orgResult.data as OrganizationRecord;
  const branding = extractBranding(settingsResult.data as OrgSettingsRecord | null);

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
      showLanguageSwitcher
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
          upgradeStays={upgradeStays}
          isPartial={scope.isPartial}
          roomOffer={roomOffer}
          reloadRoomOffer={reloadRoomOfferAction}
        />
      </SpokenLanguagesOptionsProvider>{' '}
    </PublicPageLayout>
  );
}
