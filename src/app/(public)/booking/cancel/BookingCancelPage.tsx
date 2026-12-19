import { cache, createElement } from 'react';
import { Roboto } from 'next/font/google';
import { headers } from 'next/headers';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { fetchOrgAnalyticsConfig } from '@/lib/analytics/fetch-org-analytics-config';
import { isLanguageChoiceOffered } from '@/lib/i18n/server/language-choice';
import { readCspNonce } from '@/lib/security/csp-nonce';
import {
  authorizeBookingResult,
  parseBookingResultQuery,
  serializeBookingResultQuery,
} from '@/lib/services/booking/authorize-booking-result';
import { fetchBookingBalance } from '@/lib/services/booking/booking-balance-service';
import {
  buildTripPackageDescription,
  resolveAmountDue,
  resolvePaymentProviders,
  resolveRoomTypeLabel,
} from '@/lib/services/booking/booking-cancel-view-model';
import { resolveBookingResultState } from '@/lib/services/booking/booking-result-state';
import { buildResultPageUrl } from '@/lib/services/booking/booking-result-urls';
import { canRetryBookingPayment } from '@/lib/services/booking/booking-retry-eligibility';
import { fetchTravelerCount } from '@/lib/services/booking/booking-traveler-count';
import { fetchCheckoutTemplate } from '@/lib/services/booking/checkout-template-resolver';
import { fetchOrgFavicon } from '@/lib/services/booking/fetch-org-favicon';
import { fetchProcessorMethodSettings } from '@/lib/services/payments/fetch-processor-method-settings';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { type BookingBalance, summarizeBalanceOrUnpaid } from '@/lib/utils/booking-balance-summary';
import { buildBookingPageTitle } from '@/lib/utils/booking-page-title';
import { buildDateRange } from '@/lib/utils/date-utils';
import { orgFaviconMetadata } from '@/lib/utils/org-favicon';
import {
  ORGANIZATION_FOOTER_COLUMNS,
  type OrganizationFooterRow,
  toOrganizationFooterDetails,
} from '@/lib/utils/organization-footer-details';
import { resolveDisplayPaymentMethod } from '@/lib/utils/payment-method-label';
import { filterMethodsForProcessor } from '@/lib/utils/payment-provider-enablement';
import { normalizePaymentProviderKey } from '@/lib/utils/payment-provider-key';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';
import AlreadyPaidContent from '@/components/booking/AlreadyPaidContent';
import BasicCancelRetryForm from '@/components/booking/BasicCancelRetryForm';
import ContactMethods from '@/components/booking/ContactMethods';
import OrgAnalytics from '@/components/booking/OrgAnalytics';
import {
  type CustomCancelTemplateProps,
  type CustomTemplateBookingSummary,
  resolveCustomCancelTemplate,
} from '@/components/booking/templates/TemplateRegistry';
import BookingNotFound from '@/components/public/BookingNotFound';
import PublicPageLayout from '@/components/public/PublicPageLayout';

import type { OrgAnalyticsConfig } from '@/lib/analytics/org-analytics-mode';
import type { PaymentProvidersConfig } from '@/lib/services/booking/booking-cancel-view-model';
import type { ProcessorMethodSettings } from '@/lib/utils/payment-provider-enablement';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

const roboto = Roboto({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
});

interface PageProps {
  searchParams: Promise<{
    booking_id?: string;
    session_id?: string;
    token?: string;
    payment_id?: string;
  }>;
}

interface RoomSelectionItem {
  room_type_label?: string | null;
  quantity?: number;
}

interface BookingRecord {
  id: string;
  booking_number: string;
  organization_id: string;
  trip_id: string;
  booking_status: string;
  payment_status: string;
  payment_method: string;
  payment_provider: string | null;
  pilgrims_count: number;
  total_amount: number;
  deposit_amount: number | null;
  room_selection: RoomSelectionItem[] | null;
}

interface TripRecord {
  id: string;
  slug: string;
  trip_name: string;
  organization_id: string;
  start_date: string;
  end_date: string;
}

export interface OrganizationRecord extends OrganizationFooterRow {
  id: string;
  company_name: string;
  email: string | null;
  phone: string | null;
  slug: string | null;
  website: string | null;
}

export interface OrgSettingsRecord {
  branding_header_background_color: string | null;
  branding_logo_url: string | null;
  branding_secondary_color: string | null;
  branding_background_color: string | null;
  branding_button_color: string | null;
  payment_providers_default?: PaymentProvidersConfig;
}

interface TripSettingsRecord {
  payment_providers: PaymentProvidersConfig;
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

async function fetchBooking(bookingId: string): Promise<BookingRecord | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('bookings')
    .select(
      'id, booking_number, organization_id, trip_id, booking_status, payment_status, payment_method, payment_provider, pilgrims_count, total_amount, deposit_amount, room_selection',
    )
    .eq('id', bookingId)
    .maybeSingle();
  return data as BookingRecord | null;
}

async function fetchTrip(tripId: string): Promise<TripRecord | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('trips')
    .select('id, slug, trip_name, organization_id, start_date, end_date')
    .eq('id', tripId)
    .maybeSingle();
  return data as TripRecord | null;
}

export async function fetchOrganization(
  organizationId: string,
): Promise<OrganizationRecord | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('organizations')
    .select(`id, company_name, email, phone, slug, ${ORGANIZATION_FOOTER_COLUMNS}`)
    .eq('id', organizationId)
    .maybeSingle();
  return data ? ({ ...data, website: null } as OrganizationRecord) : null;
}

export async function fetchOrgSettings(organizationId: string): Promise<OrgSettingsRecord | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('organization_booking_settings')
    .select(
      'branding_header_background_color, branding_logo_url, branding_secondary_color, branding_background_color, branding_button_color, payment_providers_default',
    )
    .eq('organization_id', organizationId)
    .maybeSingle();
  return data as OrgSettingsRecord | null;
}

async function fetchTripSettings(tripId: string): Promise<TripSettingsRecord | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('trip_booking_settings')
    .select('payment_providers')
    .eq('trip_id', tripId)
    .maybeSingle();
  return data as TripSettingsRecord | null;
}

async function loadBookingData(bookingId: string) {
  const booking = await fetchBooking(bookingId);
  if (!booking) {
    return null;
  }

  const [
    trip,
    organization,
    orgSettings,
    tripSettings,
    checkoutTemplate,
    analyticsConfig,
    faviconUrl,
    cspNonce,
    processorSettings,
  ] = await Promise.all([
    fetchTrip(booking.trip_id),
    fetchOrganization(booking.organization_id),
    fetchOrgSettings(booking.organization_id),
    fetchTripSettings(booking.trip_id),
    fetchCheckoutTemplate(booking.organization_id),
    // Fail-open single-column queries, like on the booking + success pages.
    fetchOrgAnalyticsConfig(booking.organization_id),
    fetchOrgFavicon(booking.organization_id),
    readCspNonce(),
    fetchProcessorMethodSettings(booking.organization_id),
  ]);

  if (!trip || !organization) {
    return null;
  }

  return {
    booking,
    trip,
    organization,
    orgSettings,
    tripSettings,
    checkoutTemplate,
    analyticsConfig,
    faviconUrl,
    cspNonce,
    processorSettings,
  };
}

function resultQueryOf(params: Awaited<PageProps['searchParams']>): string {
  return serializeBookingResultQuery({
    sessionId: params.session_id,
    token: params.token,
    paymentId: params.payment_id,
  });
}

async function loadAuthorizedBookingData(bookingId: string, serializedQuery: string) {
  const data = await authorizeBookingResult(
    await loadBookingData(bookingId),
    parseBookingResultQuery(serializedQuery),
  );
  if (!data) {
    return null;
  }
  const [travelersCount, balance] = await Promise.all([
    fetchTravelerCount(data.booking.id, data.booking.pilgrims_count),
    fetchBookingBalance(data.booking.id),
  ]);
  return { ...data, travelersCount, balance };
}

// Read-only, so generateMetadata and the page body can share one lookup;
// React's cache() keeps it to a single set of queries per request. A booking
// without proof reads like an unknown one (card #396).
const fetchBookingData = cache(loadAuthorizedBookingData);

// A missing or unknown booking renders BookingNotFound; empty metadata there
// keeps the root layout's "Rihlaah" title instead of a half-built one.
export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = await searchParams;
  const bookingId = params.booking_id;

  if (!bookingId) {
    return {};
  }

  const data = await fetchBookingData(bookingId, resultQueryOf(params));
  const title = buildBookingPageTitle(data?.trip.trip_name, data?.organization.company_name);
  return { ...(title ? { title } : {}), ...orgFaviconMetadata(data?.faviconUrl) };
}

export default async function BookingCancelPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const bookingId = params.booking_id;
  const showLanguageSwitcher = await isLanguageChoiceOffered();

  const data = bookingId ? await fetchBookingData(bookingId, resultQueryOf(params)) : null;

  if (!bookingId || !data) {
    return (
      <BookingNotFound
        organization={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
        showLanguageSwitcher={showLanguageSwitcher}
      />
    );
  }

  if (resolveBookingResultState(data.booking) === 'paid') {
    return (
      <AlreadyPaidCancelContent
        data={data}
        bookingUrl={await successUrlFor(data, params)}
        showLanguageSwitcher={showLanguageSwitcher}
      />
    );
  }

  const CustomCancelTemplate = resolveCustomCancelTemplate(data.checkoutTemplate);
  const pageContent = CustomCancelTemplate ? (
    <CelebrityHolidaysHadjCancelContent data={data} Component={CustomCancelTemplate} />
  ) : (
    <BasicCancelContent data={data} showLanguageSwitcher={showLanguageSwitcher} />
  );

  return (
    <CancelPageWithAnalytics
      analyticsConfig={data.analyticsConfig}
      cspNonce={data.cspNonce}
      pageContent={pageContent}
    />
  );
}

// Same proof and booking host path as this request, pointed at the success page.
async function successUrlFor(
  data: LoadedBookingData,
  params: Awaited<PageProps['searchParams']>,
): Promise<string> {
  const proof = {
    bookingId: data.booking.id,
    sessionId: params.session_id,
    token: params.token,
    paymentId: params.payment_id,
  };
  const location = { host: (await headers()).get('host'), orgSlug: data.organization.slug };
  return buildResultPageUrl('success', proof, location);
}

interface CancelPageWithAnalyticsProps {
  analyticsConfig: OrgAnalyticsConfig;
  cspNonce: string | undefined;
  pageContent: ReactNode;
}

// Loads the organization's GA/GTM on the booking-failed page too (basic and
// custom templates alike); GTM's own page_view covers it, so no funnel event
// is fired here. Same shape as PublicBookingPage.tsx's BookingPageWithAnalytics.
export function CancelPageWithAnalytics({
  analyticsConfig,
  cspNonce,
  pageContent,
}: CancelPageWithAnalyticsProps) {
  return (
    <>
      <OrgAnalytics {...analyticsConfig} nonce={cspNonce} />
      {pageContent}
    </>
  );
}

export interface LoadedBookingData {
  booking: BookingRecord;
  trip: TripRecord;
  organization: OrganizationRecord;
  orgSettings: OrgSettingsRecord | null;
  tripSettings: TripSettingsRecord | null;
  processorSettings: ProcessorMethodSettings | null;
  // Every traveller incl. bedless children (card #451); pilgrims_count otherwise.
  travelersCount?: number;
  // public.booking_balance; null when it could not be read.
  balance?: BookingBalance | null;
}

interface CelebrityHolidaysHadjCancelContentProps {
  data: LoadedBookingData;
  Component: React.ComponentType<CustomCancelTemplateProps>;
}

// "Openstaand" is what a retry would charge (resolveAmountDue); "Betaald" is
// the real payment state (net_paid from booking_balance), like the success page.
function buildCancelBookingSummary(data: LoadedBookingData): CustomTemplateBookingSummary {
  const { booking, trip } = data;
  const amountDue = resolveAmountDue(booking, data.balance);
  const summary = summarizeBalanceOrUnpaid(data.balance, booking.total_amount);

  return {
    bookingNumber: booking.booking_number,
    tripName: trip.trip_name,
    dateRange: buildDateRange(trip.start_date, trip.end_date),
    travelersCount: data.travelersCount ?? booking.pilgrims_count,
    totalAmount: booking.total_amount,
    paidAmount: summary.paid,
    outstandingAmount: amountDue,
    paymentMethodLabel: resolveDisplayPaymentMethod(booking),
  };
}

// Card #309: a Mollie organization's retry list hides the methods Mollie has
// not activated, the same filter the booking page applies (card #307).
function resolveRetryPaymentProviders(
  data: LoadedBookingData,
): Record<string, boolean | undefined> {
  const configured = resolvePaymentProviders(
    data.tripSettings?.payment_providers ?? null,
    data.orgSettings?.payment_providers_default ?? null,
  );
  return filterMethodsForProcessor(configured, data.processorSettings) ?? configured;
}

export function buildCustomCancelTemplateProps(
  data: LoadedBookingData,
  now: Date = new Date(),
): CustomCancelTemplateProps {
  const { booking, trip, organization, orgSettings } = data;
  const branding = extractBranding(orgSettings);

  return {
    org: {
      companyName: organization.company_name || '',
      phone: organization.phone || null,
      email: organization.email || null,
      website: organization.website,
      logoUrl: branding.logoUrl,
      ...toOrganizationFooterDetails(organization),
    },
    orgSlug: organization.slug || '',
    bookingId: booking.id,
    packageDescription: buildTripPackageDescription({
      tripName: trip.trip_name,
      startDate: trip.start_date,
      endDate: trip.end_date,
      roomTypeLabel: resolveRoomTypeLabel(booking.room_selection),
    }),
    amountDue: resolveAmountDue(booking, data.balance),
    paymentProviders: resolveRetryPaymentProviders(data),
    initialProvider: normalizePaymentProviderKey(booking.payment_provider),
    paymentMethod: booking.payment_method,
    // Card #563: no retry once the trip has departed (checkout refuses it too).
    canRetry: canRetryBookingPayment({ ...booking, trip_start_date: trip.start_date }, now),
    returnLink: buildReturnLink(organization, trip.slug),
    booking: buildCancelBookingSummary(data),
  };
}

// createElement instead of JSX: the component reference comes from a
// module-level registry (TemplateRegistry.tsx), which the
// react-hooks/static-components heuristic cannot see — same reasoning as
// PublicBookingPage.tsx's renderCustomCheckout.
function CelebrityHolidaysHadjCancelContent({
  data,
  Component,
}: CelebrityHolidaysHadjCancelContentProps) {
  return createElement(Component, buildCustomCancelTemplateProps(data));
}

// Card #309: the basic template offers the same retry as the custom ones,
// built from the same props, and only while the booking is still retryable.
function buildRetryForm(data: LoadedBookingData, buttonColor: string | null): ReactNode {
  const props = buildCustomCancelTemplateProps(data);
  if (!props.canRetry) {
    return null;
  }
  return <BasicCancelRetryForm {...props} buttonColor={buttonColor} />;
}

// The branded frame of the basic template, shared by the failed and the
// already-paid state of this page.
function BasicCancelFrame({
  data,
  showLanguageSwitcher,
  children,
}: {
  data: LoadedBookingData;
  showLanguageSwitcher: boolean;
  children: ReactNode;
}) {
  const { organization, orgSettings } = data;
  const branding = extractBranding(orgSettings);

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
        showLanguageSwitcher={showLanguageSwitcher}
      >
        {children}
      </PublicPageLayout>
    </div>
  );
}

// PLAT-244: every checkout template shows this plain page for a paid booking.
function AlreadyPaidCancelContent({
  data,
  bookingUrl,
  showLanguageSwitcher,
}: {
  data: LoadedBookingData;
  bookingUrl: string;
  showLanguageSwitcher: boolean;
}) {
  const branding = extractBranding(data.orgSettings);
  return (
    <BasicCancelFrame data={data} showLanguageSwitcher={showLanguageSwitcher}>
      <AlreadyPaidContent
        bookingUrl={bookingUrl}
        organizationEmail={data.organization.email || null}
        organizationPhone={data.organization.phone || null}
        secondaryColor={branding.secondaryColor}
        backgroundColor={branding.backgroundColor}
      />
    </BasicCancelFrame>
  );
}

export function BasicCancelContent({
  data,
  showLanguageSwitcher = false,
}: {
  data: LoadedBookingData;
  showLanguageSwitcher?: boolean;
}) {
  const { organization, trip, orgSettings } = data;
  const branding = extractBranding(orgSettings);

  return (
    <BasicCancelFrame data={data} showLanguageSwitcher={showLanguageSwitcher}>
      <CancelContent
        organizationEmail={organization.email || null}
        organizationPhone={organization.phone || null}
        returnLink={buildReturnLink(organization, trip.slug)}
        secondaryColor={branding.secondaryColor}
        backgroundColor={branding.backgroundColor}
        retryForm={buildRetryForm(data, branding.buttonColor)}
      />
    </BasicCancelFrame>
  );
}

interface CancelContentProps {
  organizationEmail: string | null;
  organizationPhone: string | null;
  returnLink: string;
  secondaryColor: string;
  backgroundColor: string;
  retryForm?: ReactNode;
}

function CancelContent({
  organizationEmail,
  organizationPhone,
  returnLink,
  secondaryColor,
  backgroundColor,
  retryForm,
}: CancelContentProps) {
  const translate = useTranslations('public.result');
  return (
    <div className="p-12 text-center" style={{ backgroundColor: secondaryColor }}>
      <div className="mb-8 rounded-2xl bg-[#FFEEED] p-8">
        <h1 className="mb-4 text-2xl font-bold text-gray-800">{translate('cancel.title')}</h1>
        <p className="mb-4 text-gray-700">{translate('cancel.body')}</p>
        <div className="text-gray-700">
          <p className="mb-2 font-bold">{translate('cancel.noticeTitle')}</p>
          <p>
            {translate.rich('cancel.notice', { strong: (chunks) => <strong>{chunks}</strong> })}
          </p>
        </div>
      </div>

      {retryForm}

      {(organizationEmail || organizationPhone) && (
        <div className="mb-8 text-gray-600">
          <p>
            {translate.rich('cancel.help', {
              contact: () => <ContactMethods email={organizationEmail} phone={organizationPhone} />,
            })}
          </p>
        </div>
      )}

      <Link
        href={returnLink}
        className="block w-full rounded-xl border-2 border-gray-800 py-4 text-center text-lg font-bold transition hover:brightness-95"
        style={{ backgroundColor, color: '#000000' }}
      >
        {translate('backToTrip')}
      </Link>
    </div>
  );
}
