import { cache, createElement, Fragment } from 'react';
import { Roboto } from 'next/font/google';
import { headers } from 'next/headers';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import { fetchOrgAnalyticsConfig } from '@/lib/analytics/fetch-org-analytics-config';
import { resolveTripTexts, type TripTextItem } from '@/lib/booking-settings/trip-text-items';
import { toEnabledLocale } from '@/lib/i18n/locale-registry';
import { isLanguageChoiceOffered } from '@/lib/i18n/server/language-choice';
import { getResultLanguage } from '@/lib/i18n/server/result-language';
import { readCspNonce } from '@/lib/security/csp-nonce';
import {
  authorizeBookingResult,
  parseBookingResultQuery,
  serializeBookingResultQuery,
} from '@/lib/services/booking/authorize-booking-result';
import { fetchBookingBalance } from '@/lib/services/booking/booking-balance-service';
import { resolveBookingResultState } from '@/lib/services/booking/booking-result-state';
import { buildResultPageUrl } from '@/lib/services/booking/booking-result-urls';
import { fetchTravelerCount } from '@/lib/services/booking/booking-traveler-count';
import { fetchCheckoutTemplate } from '@/lib/services/booking/checkout-template-resolver';
import { fetchOrgFavicon } from '@/lib/services/booking/fetch-org-favicon';
import { claimPurchaseEventIfDue } from '@/lib/services/booking/purchase-event-claim';
import { sendBookingConfirmation } from '@/lib/services/internal/internal-booking-confirmation-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { type BookingBalance, summarizeBalanceOrUnpaid } from '@/lib/utils/booking-balance-summary';
import { buildCanonicalBookingUrl } from '@/lib/utils/booking-page-meta';
import { buildBookingPageTitle } from '@/lib/utils/booking-page-title';
import {
  DUTCH_RESULT_LANGUAGE,
  paymentLabelsOf,
  type ResultLanguage,
} from '@/lib/utils/booking-result-language';
import { getSuccessVariant } from '@/lib/utils/booking-success-variant';
import { buildDateRange } from '@/lib/utils/date-utils';
import { orgFaviconMetadata } from '@/lib/utils/org-favicon';
import {
  ORGANIZATION_FOOTER_COLUMNS,
  type OrganizationFooterRow,
  toOrganizationFooterDetails,
} from '@/lib/utils/organization-footer-details';
import { resolveDisplayPaymentMethod } from '@/lib/utils/payment-method-label';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';
import CancelledBookingContent from '@/components/booking/CancelledBookingContent';
import ContactMethods from '@/components/booking/ContactMethods';
import OrgAnalytics from '@/components/booking/OrgAnalytics';
import PaymentProcessingContent from '@/components/booking/PaymentProcessingContent';
import { resolveCustomSuccessTemplate } from '@/components/booking/templates/TemplateRegistry';
import BookingNotFound from '@/components/public/BookingNotFound';
import PublicPageLayout from '@/components/public/PublicPageLayout';
import { useLeftToRight, useMoney } from '@/hooks/useMoney';

import BookingSuccessTracker from './BookingSuccessTracker';

import type { CustomSuccessTemplateProps } from '@/components/booking/templates/TemplateRegistry';
import type { OrgAnalyticsConfig } from '@/lib/analytics/org-analytics-mode';
import type { Metadata } from 'next';
import type { ComponentType } from 'react';

const roboto = Roboto({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
});

interface PageProps {
  searchParams: Promise<{
    booking_id?: string;
    booking?: string;
    session_id?: string;
    token?: string;
    payment_id?: string;
    method?: string;
  }>;
}

interface BookingRecord {
  id: string;
  booking_number: string;
  organization_id: string;
  trip_id: string;
  pilgrims_count: number;
  total_amount: number | null;
  deposit_amount: number | null;
  payment_method: string | null;
  payment_provider: string | null;
  payment_status: string | null;
  booking_status: string | null;
}

interface TripRecord {
  id: string;
  trip_name: string;
  start_date: string | null;
  end_date: string | null;
  slug: string | null;
  trip_code?: string | null;
}

interface OrganizationRecord extends OrganizationFooterRow {
  id: string;
  company_name: string;
  email: string | null;
  phone: string | null;
  slug: string | null;
}

interface OrgSettingsRecord {
  branding_header_background_color: string | null;
  branding_logo_url: string | null;
  branding_secondary_color: string | null;
  branding_background_color: string | null;
  branding_button_color: string | null;
}

const DUTCH_NO_AMOUNT = '€ 0,-';

// Dutch writes "€ 0,-" for no amount, as before; other languages write the
// amount like any other (card #703).
function useAmountText(): (amount: number | string | null) => string {
  const money = useMoney();
  const locale = toEnabledLocale(useLocale());
  return (amount) => {
    if (!amount) {
      return locale === 'nl' ? DUTCH_NO_AMOUNT : money(0);
    }
    return money(typeof amount === 'string' ? parseFloat(amount) : amount);
  };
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

function buildReturnLink(organization: OrganizationRecord, tripSlug: string | null): string {
  const orgSlug = organization.slug || organization.company_name.toLowerCase().replace(/\s+/g, '-');
  return `/book/${orgSlug}/${tripSlug || 'trip'}`;
}

function checkoutUrlOf(organization: OrganizationRecord, trip: TripRecord): string | null {
  return buildCanonicalBookingUrl({
    appOrigin: process.env.NEXT_PUBLIC_SITE_URL,
    orgSlug: organization.slug || organization.company_name.toLowerCase().replace(/\s+/g, '-'),
    tripSlug: trip.slug || trip.trip_code || trip.id,
  });
}

interface BookingData {
  booking: BookingRecord;
  trip: TripRecord;
  organization: OrganizationRecord;
  orgSettings: OrgSettingsRecord | null;
  analyticsConfig: OrgAnalyticsConfig;
  faviconUrl: string | null;
  cspNonce: string | undefined;
  travelersCount: number;
  // public.booking_balance; null when it could not be read.
  balance?: BookingBalance | null;
  tripTexts?: TripTextItem[];
}

async function loadTripTexts(organizationId: string, tripId: string): Promise<TripTextItem[]> {
  const supabase = getSupabaseAdmin();
  const [organization, trip] = await Promise.all([
    supabase
      .from('organization_booking_settings')
      .select('modal_config')
      .eq('organization_id', organizationId)
      .maybeSingle(),
    supabase
      .from('trip_booking_settings')
      .select('modal_config_override')
      .eq('trip_id', tripId)
      .maybeSingle(),
  ]);
  return resolveTripTexts(organization.data?.modal_config, trip.data?.modal_config_override);
}

async function loadBookingRecords(
  bookingId: string,
): Promise<Omit<BookingData, 'travelersCount'> | null> {
  const supabase = getSupabaseAdmin();

  const { data: booking } = await supabase
    .from('bookings')
    .select(
      'id, booking_number, organization_id, trip_id, pilgrims_count, total_amount, deposit_amount, payment_method, payment_provider, payment_status, booking_status',
    )
    .eq('id', bookingId)
    .maybeSingle();

  if (!booking) {
    return null;
  }

  const [tripResult, orgResult, settingsResult, analyticsConfig, faviconUrl, cspNonce] =
    await Promise.all([
      supabase
        .from('trips')
        .select('id, trip_name, start_date, end_date, slug, trip_code')
        .eq('id', booking.trip_id)
        .maybeSingle(),
      supabase
        .from('organizations')
        .select(`id, company_name, email, phone, slug, ${ORGANIZATION_FOOTER_COLUMNS}`)
        .eq('id', booking.organization_id)
        .maybeSingle(),
      supabase
        .from('organization_booking_settings')
        .select(
          'branding_header_background_color, branding_logo_url, branding_secondary_color, branding_background_color, branding_button_color',
        )
        .eq('organization_id', booking.organization_id)
        .maybeSingle(),
      // Separate, fail-open queries (see fetchOrgAnalyticsConfig) so an
      // environment where the ga_measurement_id / gtm_container_id migrations
      // haven't landed yet doesn't take the branding settingsResult query down
      // with it.
      fetchOrgAnalyticsConfig(booking.organization_id),
      fetchOrgFavicon(booking.organization_id),
      readCspNonce(),
    ]);

  if (!tripResult.data || !orgResult.data) {
    return null;
  }

  return {
    booking: booking as BookingRecord,
    trip: tripResult.data as TripRecord,
    organization: orgResult.data as OrganizationRecord,
    orgSettings: (settingsResult.data as OrgSettingsRecord) || null,
    analyticsConfig,
    faviconUrl,
    cspNonce,
  };
}

async function loadBookingData(bookingId: string): Promise<BookingData | null> {
  const records = await loadBookingRecords(bookingId);
  if (!records) {
    return null;
  }
  const { booking } = records;
  const [travelersCount, balance, tripTexts] = await Promise.all([
    fetchTravelerCount(booking.id, booking.pilgrims_count),
    fetchBookingBalance(booking.id),
    loadTripTexts(booking.organization_id, booking.trip_id).catch(() => []),
  ]);
  return { ...records, travelersCount, balance, tripTexts };
}

function resultQueryOf(params: Awaited<PageProps['searchParams']>): string {
  return serializeBookingResultQuery({
    sessionId: params.session_id,
    token: params.token,
    paymentId: params.payment_id,
  });
}

async function loadAuthorizedBookingData(
  bookingId: string,
  serializedQuery: string,
): Promise<BookingData | null> {
  return authorizeBookingResult(
    await loadBookingData(bookingId),
    parseBookingResultQuery(serializedQuery),
  );
}

// Read-only, so generateMetadata and the page body can share one lookup;
// React's cache() keeps it to a single set of queries per request. A booking
// without proof reads like an unknown one (card #396).
const fetchBookingData = cache(loadAuthorizedBookingData);

async function handleCashPaymentEmail(bookingId: string, organizationId: string): Promise<void> {
  const supabase = getSupabaseAdmin();

  const { data: existingToken } = await supabase
    .from('booking_completion_tokens')
    .select('id, token')
    .eq('booking_id', bookingId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  let completionToken: string | null = null;

  if (existingToken) {
    completionToken = existingToken.token;
  } else {
    const { data: tokenRow, error: tokenError } = await supabase.rpc(
      'rpc_generate_booking_completion_token',
      { p_booking_id: bookingId },
    );

    if (!tokenError && tokenRow && tokenRow.length > 0) {
      completionToken = tokenRow[0].token;
    }
  }

  if (!completionToken) {
    return;
  }

  await sendConfirmationEmail(bookingId, completionToken, organizationId);
}

async function sendConfirmationEmail(
  bookingId: string,
  token: string,
  organizationId: string,
): Promise<void> {
  await sendBookingConfirmation({ bookingId, token, organizationId });
}

async function processCashPayment(bookingId: string, organizationId: string): Promise<void> {
  try {
    await handleCashPaymentEmail(bookingId, organizationId);
  } catch {
    // Non-critical: continue showing success page
  }
}

// Brand info for the custom checkout templates (CustomTemplateOrgInfo);
// the booking overview travels separately in buildCustomSuccessTemplateProps.
function buildCelebrityHolidaysHadjOrgInfo(
  organization: OrganizationRecord,
  branding: ReturnType<typeof extractBranding>,
) {
  return {
    companyName: organization.company_name || '',
    phone: organization.phone || null,
    email: organization.email || null,
    website: null,
    logoUrl: branding.logoUrl,
    ...toOrganizationFooterDetails(organization),
  };
}

export function buildSuccessViewProps(
  data: BookingData,
  method?: string,
  language: ResultLanguage = DUTCH_RESULT_LANGUAGE,
) {
  const { booking, trip, organization, orgSettings, analyticsConfig, cspNonce } = data;
  const branding = extractBranding(orgSettings);
  const summary = summarizeBalanceOrUnpaid(data.balance, booking.total_amount || 0);

  return {
    booking,
    branding,
    returnLink: buildReturnLink(organization, trip.slug || trip.trip_code || trip.id),
    tripName: trip.trip_name,
    tripSlug: trip.slug,
    tripStartDate: trip.start_date,
    tripTexts: data.tripTexts,
    checkoutUrl: checkoutUrlOf(organization, trip),
    checkoutTitle:
      buildBookingPageTitle(trip.trip_name, organization.company_name) ?? trip.trip_name,
    dateRange: buildDateRange(trip.start_date, trip.end_date, language),
    displayPaymentMethod: resolveDisplayPaymentMethod(booking, method, paymentLabelsOf(language)),
    paidAmount: summary.paid,
    outstandingAmount: summary.outstanding,
    travelersCount: data.travelersCount,
    resultState: resolveBookingResultState(booking),
    organizationEmail: organization.email || null,
    organizationPhone: organization.phone || null,
    organization,
    analyticsConfig,
    cspNonce,
    celebrityHolidaysHadjOrg: buildCelebrityHolidaysHadjOrgInfo(organization, branding),
  };
}

type SuccessViewProps = ReturnType<typeof buildSuccessViewProps>;

// Cash bookings are not paid yet (card #445): the page says so instead of
// thanking for a payment.
function SuccessHeadline({ isCashBooking }: { isCashBooking: boolean }) {
  const translate = useTranslations('public.result.success');
  const variant = isCashBooking ? 'cash' : 'paid';
  return (
    <>
      <h1 className="mb-4 text-3xl font-bold text-gray-900">{translate(`${variant}Title`)}</h1>
      <p className="mb-2 text-gray-600">{translate(`${variant}Body`)}</p>
    </>
  );
}

// The custom template's contract: brand info, the return link and the same
// booking overview values the default SuccessContent renders.
export function buildCustomSuccessTemplateProps(
  props: SuccessViewProps,
): CustomSuccessTemplateProps {
  return {
    org: props.celebrityHolidaysHadjOrg,
    returnLink: props.returnLink,
    isCashBooking: props.resultState === 'cash_received',
    booking: {
      bookingNumber: props.booking.booking_number,
      tripName: props.tripName,
      dateRange: props.dateRange,
      travelersCount: props.travelersCount,
      totalAmount: props.booking.total_amount || 0,
      paidAmount: props.paidAmount,
      outstandingAmount: props.outstandingAmount,
      paymentMethodLabel: props.displayPaymentMethod,
    },
  };
}

export async function resolveSuccessTemplate(
  organizationId: string,
): Promise<ComponentType<CustomSuccessTemplateProps> | null> {
  const templateKey = await fetchCheckoutTemplate(organizationId);
  return resolveCustomSuccessTemplate(templateKey);
}

interface SuccessLayoutProps {
  props: SuccessViewProps;
  sendPurchaseEvent: boolean;
  showLanguageSwitcher: boolean;
}

// Mounted only when this request claimed the booking's purchase event.
function PurchaseTracker({ props, send }: { props: SuccessViewProps; send: boolean }) {
  if (!send) {
    return null;
  }
  return (
    <BookingSuccessTracker
      tripId={props.booking.trip_id}
      bookingId={props.booking.id}
      bookingNumber={props.booking.booking_number}
      totalAmount={props.booking.total_amount || 0}
      tripSlug={props.tripSlug}
      tripName={props.tripName}
      tripStartDate={props.tripStartDate}
      paymentMethod={props.booking.payment_method}
      depositAmount={props.booking.deposit_amount}
      tripTexts={props.tripTexts}
      checkoutUrl={props.checkoutUrl ?? undefined}
      checkoutPath={props.returnLink}
      checkoutTitle={props.checkoutTitle}
    />
  );
}

function BookingSuccessLayout({
  props,
  sendPurchaseEvent,
  showLanguageSwitcher,
}: SuccessLayoutProps) {
  return (
    <div className={roboto.className}>
      <PublicPageLayout
        settings={{
          branding_primary_color: props.branding.buttonColor,
          branding_header_background_color: props.branding.headerBackgroundColor,
          branding_background_color: props.branding.backgroundColor,
          branding_logo_url: props.branding.logoUrl,
        }}
        organization={{
          company_name: props.organization.company_name || '',
          email: props.organization.email || null,
          phone: props.organization.phone || null,
        }}
        maxWidth="max-w-2xl"
        showLanguageSwitcher={showLanguageSwitcher}
      >
        {/* Must stay before BookingSuccessTracker: its loader effect has to run before the purchase effect. */}
        <OrgAnalytics {...props.analyticsConfig} nonce={props.cspNonce} />
        <PurchaseTracker props={props} send={sendPurchaseEvent} />

        <SuccessContent
          booking={props.booking}
          travelersCount={props.travelersCount}
          isCashBooking={props.resultState === 'cash_received'}
          tripName={props.tripName}
          dateRange={props.dateRange}
          displayPaymentMethod={props.displayPaymentMethod}
          paidAmount={props.paidAmount}
          outstandingAmount={props.outstandingAmount}
          organizationEmail={props.organizationEmail}
          organizationPhone={props.organizationPhone}
          returnLink={props.returnLink}
          secondaryColor={props.branding.secondaryColor}
          backgroundColor={props.branding.backgroundColor}
        />
      </PublicPageLayout>
    </div>
  );
}

// The plain branded frame for the states every checkout template shares
// (cancelled, payment processing): no confirmation copy, no purchase tracking.
function BasicResultLayout({
  props,
  showLanguageSwitcher,
  children,
}: {
  props: SuccessViewProps;
  showLanguageSwitcher: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={roboto.className}>
      <PublicPageLayout
        settings={{
          branding_primary_color: props.branding.buttonColor,
          branding_header_background_color: props.branding.headerBackgroundColor,
          branding_background_color: props.branding.backgroundColor,
          branding_logo_url: props.branding.logoUrl,
        }}
        organization={{
          company_name: props.organization.company_name || '',
          email: props.organization.email || null,
          phone: props.organization.phone || null,
        }}
        maxWidth="max-w-2xl"
        showLanguageSwitcher={showLanguageSwitcher}
      >
        {children}
      </PublicPageLayout>
    </div>
  );
}

// Same non-visual behavior as BookingSuccessLayout (analytics + tracker) but
// renders a custom checkout template's own full page instead of the default
// PublicPageLayout + SuccessContent view.
function CustomSuccessLayout({
  props,
  sendPurchaseEvent,
  CustomTemplate,
}: Omit<SuccessLayoutProps, 'showLanguageSwitcher'> & {
  CustomTemplate: ComponentType<CustomSuccessTemplateProps>;
}) {
  return (
    <>
      {/* Must stay before BookingSuccessTracker: its loader effect has to run before the purchase effect. */}
      <OrgAnalytics {...props.analyticsConfig} nonce={props.cspNonce} />
      <PurchaseTracker props={props} send={sendPurchaseEvent} />
      {createElement(CustomTemplate, buildCustomSuccessTemplateProps(props))}
    </>
  );
}

// A missing or unknown booking renders BookingNotFound; empty metadata there
// keeps the root layout's "Rihlaah" title instead of a half-built one.
export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const params = await searchParams;
  const bookingId = params.booking_id || params.booking;

  if (!bookingId) {
    return {};
  }

  const data = await fetchBookingData(bookingId, resultQueryOf(params));
  const title = buildBookingPageTitle(data?.trip.trip_name, data?.organization.company_name);
  return { ...(title ? { title } : {}), ...orgFaviconMetadata(data?.faviconUrl) };
}

export default async function BookingSuccessPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const bookingId = params.booking_id || params.booking;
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

  const props = buildSuccessViewProps(data, params.method, await getResultLanguage());
  if (getSuccessVariant(data.booking) === 'cancelled') {
    return <CancelledResult props={props} showLanguageSwitcher={showLanguageSwitcher} />;
  }
  if (props.resultState === 'processing') {
    return (
      <ProcessingResult props={props} params={params} showLanguageSwitcher={showLanguageSwitcher} />
    );
  }

  if (params.method === 'cash' && props.resultState === 'cash_received') {
    await processCashPayment(bookingId, data.booking.organization_id);
  }

  const sendPurchaseEvent = await claimPurchaseEventIfDue(data.booking.id, props.resultState);
  const CustomTemplate = await resolveSuccessTemplate(data.booking.organization_id);

  if (CustomTemplate) {
    return (
      <CustomSuccessLayout
        props={props}
        sendPurchaseEvent={sendPurchaseEvent}
        CustomTemplate={CustomTemplate}
      />
    );
  }

  return (
    <BookingSuccessLayout
      props={props}
      sendPurchaseEvent={sendPurchaseEvent}
      showLanguageSwitcher={showLanguageSwitcher}
    />
  );
}

// A payment that arrived after cancellation: the same page for every template.
function CancelledResult({
  props,
  showLanguageSwitcher,
}: {
  props: SuccessViewProps;
  showLanguageSwitcher: boolean;
}) {
  return (
    <BasicResultLayout props={props} showLanguageSwitcher={showLanguageSwitcher}>
      <CancelledBookingContent
        organizationEmail={props.organizationEmail}
        organizationPhone={props.organizationPhone}
        secondaryColor={props.branding.secondaryColor}
      />
    </BasicResultLayout>
  );
}

interface ProcessingResultProps {
  props: SuccessViewProps;
  params: Awaited<PageProps['searchParams']>;
  showLanguageSwitcher: boolean;
}

// Online and not paid yet: the stored status decides, never the return URL.
async function ProcessingResult({ props, params, showLanguageSwitcher }: ProcessingResultProps) {
  const location = { host: (await headers()).get('host'), orgSlug: props.organization.slug };
  const proof = {
    bookingId: props.booking.id,
    sessionId: params.session_id,
    token: params.token,
    paymentId: params.payment_id,
  };
  return (
    <BasicResultLayout props={props} showLanguageSwitcher={showLanguageSwitcher}>
      <PaymentProcessingContent
        bookingId={props.booking.id}
        paidUrl={buildResultPageUrl('success', proof, location)}
        retryUrl={buildResultPageUrl('cancel', proof, location)}
        organizationEmail={props.organizationEmail}
        organizationPhone={props.organizationPhone}
        secondaryColor={props.branding.secondaryColor}
      />
    </BasicResultLayout>
  );
}

interface SuccessContentProps {
  booking: BookingRecord;
  travelersCount: number;
  isCashBooking: boolean;
  tripName: string;
  dateRange: string;
  displayPaymentMethod: string;
  paidAmount: number;
  outstandingAmount: number;
  organizationEmail: string | null;
  organizationPhone: string | null;
  returnLink: string;
  secondaryColor: string;
  backgroundColor: string;
}

export function SuccessContent({
  booking,
  travelersCount,
  isCashBooking,
  tripName,
  dateRange,
  displayPaymentMethod,
  paidAmount,
  outstandingAmount,
  organizationEmail,
  organizationPhone,
  returnLink,
  secondaryColor,
  backgroundColor,
}: SuccessContentProps) {
  const translate = useTranslations('public.result');
  const amountText = useAmountText();
  return (
    <div className="p-12 text-center" style={{ backgroundColor: secondaryColor }}>
      <SuccessHeader organizationEmail={organizationEmail} isCashBooking={isCashBooking} />

      <BookingOverview
        bookingNumber={booking.booking_number}
        tripName={tripName}
        dateRange={dateRange}
        pilgrimsCount={travelersCount}
        totalAmount={amountText(booking.total_amount)}
        paidAmount={amountText(paidAmount)}
        outstandingAmount={amountText(outstandingAmount)}
        displayPaymentMethod={displayPaymentMethod}
        backgroundColor={backgroundColor}
      />

      <SuccessInstructions />

      <ContactSection organizationEmail={organizationEmail} organizationPhone={organizationPhone} />

      <Link
        href={returnLink}
        className="inline-block rounded-xl px-12 py-4 text-lg font-bold transition hover:brightness-95"
        style={{ backgroundColor, color: '#000000' }}
      >
        {translate('backToTrip')}
      </Link>
    </div>
  );
}

interface SuccessHeaderProps {
  organizationEmail: string | null;
  isCashBooking: boolean;
}

function SuccessHeader({ organizationEmail, isCashBooking }: SuccessHeaderProps) {
  const translate = useTranslations('public.result.success');
  return (
    <div className="mb-8">
      <SuccessHeadline isCashBooking={isCashBooking} />
      <p className="mb-8 text-xs text-gray-400">
        {organizationEmail
          ? translate.rich('noEmailContact', {
              email: organizationEmail,
              mail: (chunks) => (
                <a href={`mailto:${organizationEmail}`} dir="ltr" className="underline">
                  {chunks}
                </a>
              ),
            })
          : translate('noEmail')}
      </p>
    </div>
  );
}

interface BookingOverviewProps {
  bookingNumber: string;
  tripName: string;
  dateRange: string;
  pilgrimsCount: number;
  totalAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  displayPaymentMethod: string;
  backgroundColor: string;
}

function BookingOverview({
  bookingNumber,
  tripName,
  dateRange,
  pilgrimsCount,
  totalAmount,
  paidAmount,
  outstandingAmount,
  displayPaymentMethod,
  backgroundColor,
}: BookingOverviewProps) {
  const translate = useTranslations('public.result.success');
  const isolate = useLeftToRight();
  const rows = [
    { label: translate('bookingNumber'), value: isolate(bookingNumber), dir: 'ltr' as const },
    { label: translate('trip'), value: tripName, dir: 'auto' as const },
    { label: translate('dates'), value: dateRange },
    { label: translate('travelers'), value: pilgrimsCount },
    { label: translate('total'), value: totalAmount },
    { label: translate('paid'), value: paidAmount },
    { label: translate('outstanding'), value: outstandingAmount },
    { label: translate('paymentMethod'), value: displayPaymentMethod },
  ];

  return (
    <div className="mx-auto mb-8 max-w-lg rounded-2xl p-5 sm:p-8" style={{ backgroundColor }}>
      <h2 className="mb-6 text-center text-xl font-bold text-gray-900">
        {translate('overviewTitle')}
      </h2>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-[max-content_1fr]">
        {rows.map((row) => (
          <Fragment key={row.label}>
            <dt className="font-bold text-gray-700 sm:text-end">{row.label}</dt>
            <dd className="break-words text-gray-900" dir={row.dir} data-ph-mask>
              {row.value}
            </dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}

function SuccessInstructions() {
  const translate = useTranslations('public.result.success');
  return (
    <div className="mx-auto mb-8 max-w-xl space-y-1 text-center leading-relaxed text-gray-700">
      <p>{translate('stepOne')}</p>
      <p>{translate('stepTwo')}</p>
      <p>{translate('stepThree')}</p>
    </div>
  );
}

interface ContactSectionProps {
  organizationEmail: string | null;
  organizationPhone: string | null;
}

function ContactSection({ organizationEmail, organizationPhone }: ContactSectionProps) {
  const translate = useTranslations('public.result.success');
  if (!organizationEmail && !organizationPhone) {
    return null;
  }

  return (
    <div className="mb-12 text-gray-600">
      <p>
        {translate.rich('questions', {
          contact: () => <ContactMethods email={organizationEmail} phone={organizationPhone} />,
        })}
      </p>
    </div>
  );
}
