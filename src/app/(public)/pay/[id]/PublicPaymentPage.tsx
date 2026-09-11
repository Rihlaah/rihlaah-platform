import { cache } from 'react';
import { Roboto } from 'next/font/google';

import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { buildBookingPageTitle } from '@/lib/utils/booking-page-title';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';
import BookingNotFound from '@/components/public/BookingNotFound';
import PublicPageLayout from '@/components/public/PublicPageLayout';

import PaymentClient from './PaymentClient';

import type { Metadata } from 'next';

const roboto = Roboto({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
});

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    status?: string;
    redirect_status?: string;
  }>;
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
}

interface PaymentPageData {
  payment: PaymentRecord;
  booking: BookingRecord;
  organization: OrganizationRecord;
  orgSettings: OrgSettingsRecord | null;
  totalPaid: number;
}

interface BrandingValues {
  primaryColor: string;
  buttonColor: string;
  backgroundColor: string;
  headerBackgroundColor: string;
  logoUrl: string | null;
  secondaryColor: string;
}

function formatAmount(amount: number | string | null): string {
  if (!amount) {
    return '€ 0,00';
  }

  const numAmount = typeof amount === 'string' ? parseFloat(amount) : amount;
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numAmount);
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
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

  const [orgResult, settingsResult, paymentsResult] = await Promise.all([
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
    supabase
      .from('booking_payments')
      .select('amount')
      .eq('booking_id', booking.id)
      .in('stripe_status', ['paid', 'succeeded'])
      .neq('payment_type', 'refund')
      .gt('amount', 0),
  ]);

  if (orgResult.error || !orgResult.data) {
    return null;
  }

  const totalPaid =
    paymentsResult.data?.reduce((sum, row) => sum + (Number(row.amount) || 0), 0) || 0;

  return {
    payment: paymentData as unknown as PaymentRecord,
    booking,
    organization: orgResult.data as OrganizationRecord,
    orgSettings: (settingsResult.data as OrgSettingsRecord) || null,
    totalPaid,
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

export default async function PublicPaymentPage({ params, searchParams }: PageProps) {
  const { id: paymentId } = await params;
  const { status, redirect_status } = await searchParams;
  const isSuccessRedirect = redirect_status === 'succeeded' || status === 'success';

  const data = await fetchPaymentData(paymentId);

  if (!data) {
    return <BookingNotFound organization={DEFAULT_ORG_INFO} branding={DEFAULT_BRANDING} />;
  }

  const { payment, booking, organization, orgSettings, totalPaid } = data;
  const branding = extractBranding(orgSettings);
  const outstandingBalance = Math.max(0, (booking.total_amount || 0) - totalPaid);

  const blockingView = resolveBlockingView({
    booking,
    organization,
    branding,
    isSuccessRedirect,
    outstandingBalance,
    paymentAmount: Number(payment.amount),
    stripeStatus: payment.stripe_status,
  });

  if (blockingView) {
    return blockingView;
  }

  return (
    <PageWrapper organization={organization} branding={branding}>
      <PaymentFormContent
        payment={payment}
        booking={booking}
        organization={organization}
        buttonColor={branding.buttonColor}
      />
    </PageWrapper>
  );
}

interface PageWrapperProps {
  organization: OrganizationRecord;
  branding: BrandingValues;
  children: React.ReactNode;
}

function PageWrapper({ organization, branding, children }: PageWrapperProps) {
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
      >
        {children}
      </PublicPageLayout>
    </div>
  );
}

interface BlockingViewParams {
  booking: BookingRecord;
  organization: OrganizationRecord;
  branding: BrandingValues;
  isSuccessRedirect: boolean;
  outstandingBalance: number;
  paymentAmount: number;
  stripeStatus: string;
}

function resolveBlockingView(params: BlockingViewParams): React.ReactElement | null {
  const cancelledView = checkCancelledBooking(params);
  if (cancelledView) {
    return cancelledView;
  }

  const paidView = checkAlreadyPaid(params);
  if (paidView) {
    return paidView;
  }

  const overpayView = checkOverpayment(params);
  if (overpayView) {
    return overpayView;
  }

  return checkSuccessRedirect(params);
}

function checkCancelledBooking({ booking, organization, branding }: BlockingViewParams) {
  if (booking.booking_status !== 'cancelled') {
    return null;
  }

  return (
    <PageWrapper organization={organization} branding={branding}>
      <BlockingContent
        title="Betaling niet mogelijk"
        message="Deze boeking is geannuleerd. U kunt hier geen betaling meer voor verrichten."
        organization={organization}
      />
    </PageWrapper>
  );
}

function checkAlreadyPaid({
  booking,
  organization,
  branding,
  isSuccessRedirect,
  outstandingBalance,
}: BlockingViewParams) {
  if (isSuccessRedirect || (booking.payment_status !== 'paid' && outstandingBalance > 0)) {
    return null;
  }

  return (
    <PageWrapper organization={organization} branding={branding}>
      <BlockingContent
        title="Betaling reeds voldaan"
        message="Deze boeking is reeds volledig betaald. Er is geen openstaand saldo meer."
        organization={organization}
      />
    </PageWrapper>
  );
}

function checkOverpayment({
  organization,
  branding,
  outstandingBalance,
  paymentAmount,
}: BlockingViewParams) {
  if (paymentAmount <= outstandingBalance || outstandingBalance <= 0) {
    return null;
  }

  return (
    <PageWrapper organization={organization} branding={branding}>
      <BlockingContent
        title="Openstaand saldo gewijzigd"
        message={`Het bedrag van deze betaallink (${formatCurrency(paymentAmount)}) is hoger dan het huidige openstaande saldo (${formatCurrency(outstandingBalance)}).`}
        extraInfo="Vraag een nieuwe betaallink aan voor het correcte restbedrag."
        showWarning
        organization={organization}
      />
    </PageWrapper>
  );
}

function checkSuccessRedirect({
  organization,
  branding,
  isSuccessRedirect,
  stripeStatus,
}: BlockingViewParams) {
  if (stripeStatus !== 'paid' && stripeStatus !== 'succeeded' && !isSuccessRedirect) {
    return null;
  }

  return (
    <PageWrapper organization={organization} branding={branding}>
      <SuccessContent />
    </PageWrapper>
  );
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

function SuccessContent() {
  return (
    <div className="flex min-h-[500px] flex-col justify-center p-12 text-center">
      <div className="mb-4 text-green-600">
        <SuccessIcon />
      </div>
      <h1 className="mb-4 text-3xl font-bold text-gray-900">Bedankt voor uw betaling!</h1>
      <p className="text-lg leading-relaxed text-gray-600">
        We hebben uw betaling in goede orde ontvangen.
        <br />
        Nu is het aan ons om er een onvergetelijke reis van te maken. Tot snel!
      </p>
    </div>
  );
}

interface PaymentFormContentProps {
  payment: PaymentRecord;
  booking: BookingRecord;
  organization: OrganizationRecord;
  buttonColor: string;
}

function PaymentFormContent({
  payment,
  booking,
  organization,
  buttonColor,
}: PaymentFormContentProps) {
  return (
    <div className="flex min-h-[500px] flex-col justify-center p-12 text-center">
      <h1 className="mb-8 text-3xl font-bold text-gray-900">
        Betaalverzoek van {organization.company_name}
      </h1>

      <div className="mb-8 space-y-6">
        {booking.booking_number && (
          <DetailRow label="Boekingsnummer" value={`#${booking.booking_number}`} />
        )}
        {payment.description && <DetailRow label="Omschrijving" value={payment.description} />}
        {booking.trip && <DetailRow label="Reis" value={booking.trip.trip_name} />}
        <div>
          <p className="mb-2 text-lg text-gray-600">Te betalen</p>
          <p className="text-5xl font-bold text-gray-900">{formatAmount(payment.amount)}</p>
        </div>
      </div>

      <PaymentClient paymentId={payment.id} buttonColor={buttonColor} />
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="mb-1 text-base text-gray-600">{label}</p>
      <p className="text-lg text-gray-900">{value}</p>
    </div>
  );
}

function ContactInfo({ organization }: { organization: OrganizationRecord }) {
  return (
    <div className="mt-8">
      <p className="mb-4 leading-relaxed text-gray-600">
        <span className="font-semibold text-gray-900">Hulp nodig?</span>
      </p>
      <p className="mb-4 leading-relaxed text-gray-600">Neem contact op met uw reisorganisatie.</p>
      <p className="mb-4 leading-relaxed text-gray-600">
        E-mail: {organization.email || 'info@umrahtravell.nl'}
      </p>
      <p className="leading-relaxed text-gray-600">
        Telefoon: {organization.phone || '02355667785'}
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
