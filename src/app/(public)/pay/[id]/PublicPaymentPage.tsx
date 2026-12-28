import { cache } from 'react';
import { Roboto } from 'next/font/google';
import { useTranslations } from 'next-intl';

import { isLanguageChoiceOffered } from '@/lib/i18n/server/language-choice';
import { fetchBookingBalance } from '@/lib/services/booking/booking-balance-service';
import { fetchPaymentStatus } from '@/lib/services/payment/payment-status-client';
import {
  isProcessorReturn,
  resolvePublicPaymentFormNotice,
  resolvePublicPaymentView,
} from '@/lib/services/payment/public-payment-view-resolver';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { buildBookingPageTitle } from '@/lib/utils/booking-page-title';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';
import BookingNotFound from '@/components/public/BookingNotFound';
import PublicPageLayout from '@/components/public/PublicPageLayout';
import ReturnPoller from '@/components/public/ReturnPoller';
import { useLeftToRight, useMoney } from '@/hooks/useMoney';

import PaymentClient from './PaymentClient';

import type { PaymentStatusResult } from '@/lib/services/payment/payment-status-client';
import type {
  PublicPaymentFormNotice,
  PublicPaymentSearchParams,
  PublicPaymentView,
} from '@/lib/services/payment/public-payment-view-resolver';
import type { Metadata } from 'next';

const roboto = Roboto({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
});

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<PublicPaymentSearchParams>;
}

interface BookingRecord {
  id: string;
  booking_number: string;
  organization_id: string;
  booking_status: string;
  payment_status: string;
  total_amount: number;
  trip: { id: string; trip_name: string } | null;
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

interface OrgSettingsRecord {
  branding_primary_color: string | null;
  branding_button_color: string | null;
  branding_background_color: string | null;
  branding_header_background_color: string | null;
  branding_logo_url: string | null;
  branding_secondary_color: string | null;
}

interface PaymentRecord {
  id: string;
  amount: number;
  currency: string;
  payment_type: string;
  stripe_status: string;
  description: string | null;
  booking_id: string;
  payment_processor: string | null;
  payment_provider: string | null;
  external_status: string | null;
  external_payment_id: string | null;
}

interface PaymentPageData {
  payment: PaymentRecord;
  booking: BookingRecord;
  organization: OrganizationRecord;
  orgSettings: OrgSettingsRecord | null;
  // What is still open according to public.booking_balance (never negative).
  outstandingBalance: number;
}

interface BrandingValues {
  primaryColor: string;
  buttonColor: string;
  backgroundColor: string;
  headerBackgroundColor: string;
  logoUrl: string | null;
  secondaryColor: string;
}

const DEFAULT_PAY_BRANDING = {
  primaryColor: '#000000',
  backgroundColor: '#f3f4f6',
  headerBackgroundColor: '#000000',
  secondaryColor: '#ffffff',
};

function extractBranding(orgSettings: OrgSettingsRecord | null): BrandingValues {
  if (!orgSettings) {
    return {
      ...DEFAULT_PAY_BRANDING,
      buttonColor: DEFAULT_PAY_BRANDING.primaryColor,
      logoUrl: null,
    };
  }

  const primaryColor = orgSettings.branding_primary_color || DEFAULT_PAY_BRANDING.primaryColor;
  return {
    primaryColor,
    buttonColor: orgSettings.branding_button_color || primaryColor,
    backgroundColor: orgSettings.branding_background_color || DEFAULT_PAY_BRANDING.backgroundColor,
    headerBackgroundColor:
      orgSettings.branding_header_background_color || DEFAULT_PAY_BRANDING.headerBackgroundColor,
    logoUrl: orgSettings.branding_logo_url || null,
    secondaryColor: orgSettings.branding_secondary_color || DEFAULT_PAY_BRANDING.secondaryColor,
  };
}

async function loadPaymentData(paymentId: string): Promise<PaymentPageData | null> {
  const supabase = getSupabaseAdmin();

  const { data: paymentData, error: paymentError } = await supabase
    .from('booking_payments')
    .select(
      `id, amount, currency, payment_type, stripe_status, description, booking_id,
      payment_processor, payment_provider, external_status, external_payment_id,
      booking:bookings!inner(
        id, booking_number, organization_id, booking_status, payment_status, total_amount,
        trip:trips!inner(id, trip_name)
      )`,
    )
    .eq('id', paymentId)
    .single();

  if (paymentError || !paymentData) {
    return null;
  }

  const booking = paymentData.booking as unknown as BookingRecord;
  return fetchRelatedData(paymentData, booking);
}

async function fetchRelatedData(
  paymentData: unknown,
  booking: BookingRecord,
): Promise<PaymentPageData | null> {
  const supabase = getSupabaseAdmin();

  const [orgResult, settingsResult, bookingBalance] = await Promise.all([
    supabase
      .from('organizations')
      .select('id, company_name, address, postal_code, city, phone, email')
      .eq('id', booking.organization_id)
      .single(),
    supabase
      .from('organization_booking_settings')
      .select(
        'branding_primary_color, branding_button_color, branding_background_color, branding_header_background_color, branding_logo_url, branding_secondary_color',
      )
      .eq('organization_id', booking.organization_id)
      .maybeSingle(),
    fetchBookingBalance(booking.id),
  ]);

  // Without a readable balance the page cannot tell whether a payment is due.
  if (orgResult.error || !orgResult.data || !bookingBalance) {
    return null;
  }

  return {
    payment: paymentData as unknown as PaymentRecord,
    booking,
    organization: orgResult.data as OrganizationRecord,
    orgSettings: (settingsResult.data as OrgSettingsRecord) || null,
    outstandingBalance: Math.max(0, bookingBalance.balance),
  };
}

// Read-only, so generateMetadata and the page body can share one lookup;
// React's cache() keeps it to a single set of queries per request.
const fetchPaymentData = cache(loadPaymentData);

// An unknown payment renders BookingNotFound; empty metadata there keeps the
// root layout's "Rihlaah" title instead of a half-built one.
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id: paymentId } = await params;

  const data = await fetchPaymentData(paymentId);
  const title = buildBookingPageTitle(
    data?.booking.trip?.trip_name,
    data?.organization.company_name,
  );
  return title ? { title } : {};
}

// After a Mollie return the webhook may not have landed yet: pull the status
// (payment-status asks Mollie) instead of trusting the URL. Stripe rows and
// rows that already left `initiated` need no pull.
async function pullStatusOnReturn(
  payment: PaymentRecord,
  searchParams: PublicPaymentSearchParams,
): Promise<PaymentStatusResult | null> {
  const shouldPull =
    isProcessorReturn(searchParams) &&
    payment.payment_processor === 'mollie' &&
    payment.stripe_status === 'initiated';
  return shouldPull ? fetchPaymentStatus({ paymentId: payment.id }) : null;
}

export default async function PublicPaymentPage({ params, searchParams }: PageProps) {
  const { id: paymentId } = await params;
  const query = await searchParams;
  const showLanguageSwitcher = await isLanguageChoiceOffered();

  const data = await fetchPaymentData(paymentId);

  if (!data) {
    return (
      <BookingNotFound
        organization={DEFAULT_ORG_INFO}
        branding={DEFAULT_BRANDING}
        showLanguageSwitcher={showLanguageSwitcher}
      />
    );
  }

  const { payment, booking, organization, orgSettings, outstandingBalance } = data;
  const branding = extractBranding(orgSettings);
  const viewInput = {
    booking,
    payment,
    outstandingBalance,
    searchParams: query,
    pulledStatus: await pullStatusOnReturn(payment, query),
  };
  const view = resolvePublicPaymentView(viewInput);

  return (
    <PageWrapper
      organization={organization}
      branding={branding}
      showLanguageSwitcher={showLanguageSwitcher}
    >
      <PaymentViewContent
        view={view}
        notice={resolvePublicPaymentFormNotice(viewInput)}
        data={data}
        outstandingBalance={viewInput.outstandingBalance}
        buttonColor={branding.buttonColor}
      />
    </PageWrapper>
  );
}

interface PageWrapperProps {
  organization: OrganizationRecord;
  branding: BrandingValues;
  showLanguageSwitcher: boolean;
  children: React.ReactNode;
}

function PageWrapper({ organization, branding, showLanguageSwitcher, children }: PageWrapperProps) {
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
        maxWidth="max-w-lg"
        showLanguageSwitcher={showLanguageSwitcher}
      >
        {children}
      </PublicPageLayout>
    </div>
  );
}

interface PaymentViewContentProps {
  view: PublicPaymentView;
  notice: PublicPaymentFormNotice;
  data: PaymentPageData;
  outstandingBalance: number;
  buttonColor: string;
}

function PaymentViewContent({
  view,
  notice,
  data,
  outstandingBalance,
  buttonColor,
}: PaymentViewContentProps) {
  const { payment, booking, organization } = data;
  switch (view) {
    case 'success':
      return <SuccessContent amount={payment.amount} bookingNumber={booking.booking_number} />;
    case 'form':
      return (
        <PaymentFormContent
          payment={payment}
          booking={booking}
          organization={organization}
          buttonColor={buttonColor}
          notice={notice}
        />
      );
    default:
      return (
        <BlockingViewContent view={view} data={data} outstandingBalance={outstandingBalance} />
      );
  }
}

type BlockingView = Exclude<PublicPaymentView, 'success' | 'form'>;

function blockingCopy(
  view: BlockingView,
  amounts: { linkAmount: string; openAmount: string },
  translate: (key: string, values?: Record<string, string>) => string,
) {
  const copies: Record<BlockingView, Omit<BlockingContentProps, 'organization'>> = {
    cancelled: {
      title: translate('blocked.cancelledTitle'),
      message: translate('blocked.cancelledMessage'),
    },
    // Card #646: an organizer link closed by an amendment (B11).
    link_expired: {
      title: translate('blocked.expiredTitle'),
      message: translate('errors.linkExpired'),
      showWarning: true,
    },
    already_paid: {
      title: translate('blocked.alreadyPaidTitle'),
      message: translate('blocked.alreadyPaidMessage'),
    },
    overpaid: {
      title: translate('blocked.overpaidTitle'),
      message: translate('blocked.overpaidMessage', amounts),
      extraInfo: translate('blocked.overpaidExtra'),
      showWarning: true,
    },
  };
  return copies[view];
}

function BlockingViewContent(props: {
  view: BlockingView;
  data: PaymentPageData;
  outstandingBalance: number;
}) {
  const translate = useTranslations('public.pay');
  const money = useMoney();
  const amounts = {
    linkAmount: money(Number(props.data.payment.amount)),
    openAmount: money(props.outstandingBalance),
  };
  const copy = blockingCopy(props.view, amounts, translate);
  return <BlockingContent {...copy} organization={props.data.organization} />;
}

interface BlockingContentProps {
  title: string;
  message: string;
  extraInfo?: string;
  showWarning?: boolean;
  organization: OrganizationRecord;
}

function BlockingContent({
  title,
  message,
  extraInfo,
  showWarning = false,
  organization,
}: BlockingContentProps) {
  return (
    <div className="flex min-h-[500px] flex-col justify-center p-12 text-center">
      <div className="mb-6 flex justify-center">
        {showWarning ? <WarningIcon /> : <SuccessIcon />}
      </div>
      <h1 className="mb-4 text-2xl font-bold text-gray-900">{title}</h1>
      <p className="mb-4 leading-relaxed text-gray-600">{message}</p>
      {extraInfo && <p className="mb-4 leading-relaxed text-gray-600">{extraInfo}</p>}
      <ContactInfo organization={organization} />
    </div>
  );
}

// Card #445: the thank-you names what was paid and for which booking.
function SuccessContent({ amount, bookingNumber }: { amount: number; bookingNumber: string }) {
  const translate = useTranslations('public.pay');
  const money = useMoney();
  return (
    <div className="flex min-h-[500px] flex-col justify-center p-12 text-center">
      <div className="mb-4 text-green-600">
        <SuccessIcon />
      </div>
      <h1 className="mb-4 text-3xl font-bold text-gray-900">{translate('success.title')}</h1>
      <p className="text-lg leading-relaxed text-gray-600">
        {translate('success.received')}
        <br />
        {translate('success.closing')}
      </p>
      <div className="mt-8 space-y-6">
        <DetailRow label={translate('success.paidAmount')} value={money(Number(amount) || 0)} />
        {bookingNumber && (
          <DetailRow label={translate('bookingNumber')} value={`#${bookingNumber}`} dir="ltr" />
        )}
      </div>
    </div>
  );
}

interface PaymentFormContentProps {
  payment: PaymentRecord;
  booking: BookingRecord;
  organization: OrganizationRecord;
  buttonColor: string;
  notice: PublicPaymentFormNotice;
}

function PaymentFormContent({
  payment,
  booking,
  organization,
  buttonColor,
  notice,
}: PaymentFormContentProps) {
  const translate = useTranslations('public.pay');
  const money = useMoney();
  const isolate = useLeftToRight();
  return (
    <div className="flex min-h-[500px] flex-col justify-center p-12 text-center">
      <h1 className="mb-8 text-3xl font-bold text-gray-900">
        {translate('form.title', { organization: isolate(organization.company_name) })}
      </h1>

      {notice && (
        <PaymentFormNotice notice={notice} payment={payment} organization={organization} />
      )}

      <div className="mb-8 space-y-6">
        {booking.booking_number && (
          <DetailRow
            label={translate('bookingNumber')}
            value={`#${booking.booking_number}`}
            dir="ltr"
          />
        )}
        {payment.description && (
          <DetailRow label={translate('form.description')} value={payment.description} dir="auto" />
        )}
        {booking.trip && (
          <DetailRow label={translate('form.trip')} value={booking.trip.trip_name} dir="auto" />
        )}
        <div>
          <p className="mb-2 text-lg text-gray-600">{translate('form.amountDue')}</p>
          <p className="text-5xl font-bold text-gray-900">{money(Number(payment.amount) || 0)}</p>
        </div>
      </div>

      <PaymentClient
        paymentId={payment.id}
        buttonColor={buttonColor}
        isRetry={notice === 'failed'}
      />
    </div>
  );
}

interface PaymentFormNoticeProps {
  notice: Exclude<PublicPaymentFormNotice, null>;
  payment: PaymentRecord;
  organization: OrganizationRecord;
}

// Shown after a processor return that did not (yet) end in a payment. While
// it is still processing, ReturnPoller reloads the page once the payment is
// settled (the ?return=1 reload resolves the view from the stored row); a
// failed or still unconfirmed payment after 30 s lands on ?status=failed.
function PaymentFormNotice({ notice, payment, organization }: PaymentFormNoticeProps) {
  const translate = useTranslations('public.pay');
  const processingText = useTranslations('public.notices.processing');
  if (notice === 'failed') {
    return (
      <div className="mb-8 rounded-lg border border-red-200 bg-red-50 p-4" role="alert">
        <p className="text-red-700">{translate('failedNotice')}</p>
      </div>
    );
  }

  const pageUrl = `/pay/${encodeURIComponent(payment.id)}?return=1`;
  const failedUrl = `/pay/${encodeURIComponent(payment.id)}?status=failed`;
  return (
    <div className="mb-8 rounded-lg border border-gray-200 bg-gray-50 p-4">
      <p className="mb-2 text-gray-700">{processingText('title')}</p>
      <ReturnPoller
        paymentId={payment.id}
        bookingId={payment.booking_id}
        paidUrl={pageUrl}
        failedUrl={failedUrl}
        fallbackUrl={pageUrl}
        exhaustedUrl={failedUrl}
        fallbackLabel={translate('refreshPage')}
        contact={{ email: organization.email, phone: organization.phone }}
      />
    </div>
  );
}

function DetailRow({ label, value, dir }: { label: string; value: string; dir?: 'ltr' | 'auto' }) {
  return (
    <div>
      <p className="mb-1 text-base text-gray-600">{label}</p>
      <p className="text-lg text-gray-900" dir={dir} data-ph-mask>
        {value}
      </p>
    </div>
  );
}

function ContactInfo({ organization }: { organization: OrganizationRecord }) {
  const translate = useTranslations('public.pay.contact');
  const isolate = useLeftToRight();
  return (
    <div className="mt-8">
      <p className="mb-4 leading-relaxed text-gray-600">
        <span className="font-semibold text-gray-900">{translate('needHelp')}</span>
      </p>
      <p className="mb-4 leading-relaxed text-gray-600">{translate('contactOrganisation')}</p>
      <p className="mb-4 leading-relaxed text-gray-600">
        {translate('email', { email: isolate(organization.email || 'info@umrahtravell.nl') })}
      </p>
      <p className="leading-relaxed text-gray-600">
        {translate('phone', { phone: isolate(organization.phone || '02355667785') })}
      </p>
    </div>
  );
}

function WarningIcon() {
  return (
    <svg className="h-40 w-40 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  );
}

function SuccessIcon() {
  return (
    <svg
      className="mx-auto h-20 w-20 text-green-600"
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      strokeWidth={3}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
      />
    </svg>
  );
}
