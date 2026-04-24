import { Roboto } from 'next/font/google';
import Link from 'next/link';

import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';
import BookingNotFound from '@/components/public/BookingNotFound';
import PublicPageLayout from '@/components/public/PublicPageLayout';

import BookingSuccessTracker from './BookingSuccessTracker';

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
    method?: string;
  }>;
}

interface BookingRecord {
  id: string;
  booking_number: string;
  organisation_id: string;
  trip_id: string;
  pilgrims_count: number;
  total_amount: number | null;
  deposit_amount: number | null;
  payment_method: string | null;
  payment_provider: string | null;
  payment_status: string | null;
}

interface TripRecord {
  id: string;
  reisnaam: string;
  startdatum: string | null;
  einddatum: string | null;
  slug: string | null;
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

const PAYMENT_METHOD_MAP: Record<string, string> = {
  full: 'Volledig betaald',
  deposit: 'Aanbetaling',
  cash: 'Contant betalen op kantoor',
  ideal: 'iDEAL',
  bancontact: 'Bancontact',
  credit_card: 'Creditcard',
  credit_debit: 'Creditcard',
  card: 'Creditcard',
  sofort: 'Sofort',
  giropay: 'Giropay',
  eps: 'EPS',
  p24: 'Przelewy24',
  sepa_debit: 'SEPA Direct Debit',
};

function formatPaymentMethod(paymentMethod: string | null): string {
  if (!paymentMethod) {
    return 'Onbekend';
  }

  const method = paymentMethod.toLowerCase();
  if (PAYMENT_METHOD_MAP[method]) {
    return PAYMENT_METHOD_MAP[method];
  }

  for (const [key, value] of Object.entries(PAYMENT_METHOD_MAP)) {
    if (method.includes(key)) {
      return value;
    }
  }

  return paymentMethod.charAt(0).toUpperCase() + paymentMethod.slice(1);
}

function formatAmount(amount: number | string | null): string {
  if (!amount) {
    return '€ 0,-';
  }

  const numAmount = typeof amount === 'string' ? parseFloat(amount) : amount;
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numAmount);
}

function formatDate(dateString: string | null): string {
  if (!dateString) {
    return '';
  }

  try {
    const date = new Date(dateString);
    return date.toLocaleDateString('nl-NL', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return dateString;
  }
}

function buildDateRange(startDate: string | null, endDate: string | null): string {
  const start = formatDate(startDate);
  const end = formatDate(endDate);

  if (start && end) {
    return `${start} t/m ${end}`;
  }
  return start || end || 'Datum niet beschikbaar';
}

function calculatePaidAmount(booking: BookingRecord): number {
  const totalAmount = booking.total_amount || 0;
  const depositAmount = booking.deposit_amount || 0;

  if (booking.payment_status === 'paid') {
    return totalAmount;
  }
  if (booking.payment_status === 'deposit_paid') {
    return depositAmount;
  }
  return 0;
}

function resolveDisplayPaymentMethod(booking: BookingRecord, method?: string): string {
  if (method === 'cash') {
    return 'Contant betalen op kantoor';
  }

  return booking.payment_provider
    ? formatPaymentMethod(booking.payment_provider)
    : formatPaymentMethod(booking.payment_method);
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

function buildReturnLink(organisation: OrganisationRecord, tripSlug: string | null): string {
  const orgSlug = organisation.slug || organisation.bedrijfsnaam.toLowerCase().replace(/\s+/g, '-');
  return `/book/${orgSlug}/${tripSlug || 'trip'}`;
}

interface BookingData {
  booking: BookingRecord;
  trip: TripRecord;
  organisation: OrganisationRecord;
  orgSettings: OrgSettingsRecord | null;
}

async function fetchBookingData(bookingId: string): Promise<BookingData | null> {
  const supabase = getSupabaseAdmin();

  const { data: booking } = await supabase
    .from('bookings')
    .select(
      'id, booking_number, organisation_id, trip_id, pilgrims_count, total_amount, deposit_amount, payment_method, payment_provider, payment_status',
    )
    .eq('id', bookingId)
    .maybeSingle();

  if (!booking) {
    return null;
  }

  const [tripResult, orgResult, settingsResult] = await Promise.all([
    supabase
      .from('trips')
      .select('id, reisnaam, startdatum, einddatum, slug')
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

async function handleCashPaymentEmail(bookingId: string, organisationId: string): Promise<void> {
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

  await sendConfirmationEmail(bookingId, completionToken, organisationId);
}

async function sendConfirmationEmail(
  bookingId: string,
  token: string,
  organisationId: string,
): Promise<void> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const adminSecret = process.env.ADMIN_SECRET;
  if (!adminSecret) {
    throw new Error('ADMIN_SECRET environment variable is not configured');
  }

  await fetch(`${siteUrl}/api/internal/send-booking-confirmation`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-admin-secret': adminSecret,
    },
    body: JSON.stringify({ bookingId, token, organisationId }),
  });
}

async function processCashPayment(bookingId: string, organisationId: string): Promise<void> {
  try {
    await handleCashPaymentEmail(bookingId, organisationId);
  } catch {
    // Non-critical: continue showing success page
  }
}

function buildSuccessViewProps(data: BookingData, method?: string) {
  const { booking, trip, organisation, orgSettings } = data;
  const branding = extractBranding(orgSettings);
  const paidAmount = calculatePaidAmount(booking);

  return {
    booking,
    branding,
    returnLink: buildReturnLink(organisation, trip.slug),
    tripName: trip.reisnaam,
    dateRange: buildDateRange(trip.startdatum, trip.einddatum),
    displayPaymentMethod: resolveDisplayPaymentMethod(booking, method),
    paidAmount,
    outstandingAmount: (booking.total_amount || 0) - paidAmount,
    organisationEmail: organisation.email || '[organisatie.email]',
    organisationPhone: organisation.telefoon || '[organisatie.telefoon]',
    organisation,
  };
}

export default async function BookingSuccessPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const bookingId = params.booking_id || params.booking;

  if (!bookingId) {
    return <BookingNotFound organisation={DEFAULT_ORG_INFO} branding={DEFAULT_BRANDING} />;
  }

  const data = await fetchBookingData(bookingId);

  if (!data) {
    return <BookingNotFound organisation={DEFAULT_ORG_INFO} branding={DEFAULT_BRANDING} />;
  }

  if (params.method === 'cash') {
    await processCashPayment(bookingId, data.booking.organisation_id);
  }

  const props = buildSuccessViewProps(data, params.method);

  return (
    <div className={roboto.className}>
      <PublicPageLayout
        settings={{
          branding_primary_color: props.branding.buttonColor,
          branding_header_background_color: props.branding.headerBackgroundColor,
          branding_background_color: props.branding.backgroundColor,
          branding_logo_url: props.branding.logoUrl,
        }}
        organisation={{
          bedrijfsnaam: props.organisation.bedrijfsnaam || '',
          email: props.organisation.email || null,
          telefoon: props.organisation.telefoon || null,
        }}
        maxWidth="max-w-2xl"
      >
        <BookingSuccessTracker tripId={props.booking.trip_id} />

        <SuccessContent
          booking={props.booking}
          tripName={props.tripName}
          dateRange={props.dateRange}
          displayPaymentMethod={props.displayPaymentMethod}
          paidAmount={props.paidAmount}
          outstandingAmount={props.outstandingAmount}
          organisationEmail={props.organisationEmail}
          organisationPhone={props.organisationPhone}
          returnLink={props.returnLink}
          secondaryColor={props.branding.secondaryColor}
          backgroundColor={props.branding.backgroundColor}
        />
      </PublicPageLayout>
    </div>
  );
}

interface SuccessContentProps {
  booking: BookingRecord;
  tripName: string;
  dateRange: string;
  displayPaymentMethod: string;
  paidAmount: number;
  outstandingAmount: number;
  organisationEmail: string;
  organisationPhone: string;
  returnLink: string;
  secondaryColor: string;
  backgroundColor: string;
}

function SuccessContent({
  booking,
  tripName,
  dateRange,
  displayPaymentMethod,
  paidAmount,
  outstandingAmount,
  organisationEmail,
  organisationPhone,
  returnLink,
  secondaryColor,
  backgroundColor,
}: SuccessContentProps) {
  return (
    <div className="p-12 text-center" style={{ backgroundColor: secondaryColor }}>
      <SuccessHeader organisationEmail={organisationEmail} />

      <BookingOverview
        bookingNumber={booking.booking_number}
        tripName={tripName}
        dateRange={dateRange}
        pilgrimsCount={booking.pilgrims_count}
        totalAmount={formatAmount(booking.total_amount)}
        paidAmount={formatAmount(paidAmount)}
        outstandingAmount={formatAmount(outstandingAmount)}
        displayPaymentMethod={displayPaymentMethod}
        backgroundColor={backgroundColor}
      />

      <SuccessInstructions />

      <ContactSection organisationEmail={organisationEmail} organisationPhone={organisationPhone} />

      <Link
        href={returnLink}
        className="inline-block rounded-xl px-12 py-4 text-lg font-bold transition hover:brightness-95"
        style={{ backgroundColor, color: '#000000' }}
      >
        Terug naar reisinformatie
      </Link>
    </div>
  );
}

interface SuccessHeaderProps {
  organisationEmail: string;
}

function SuccessHeader({ organisationEmail }: SuccessHeaderProps) {
  return (
    <div className="mb-8">
      <h1 className="mb-4 text-3xl font-bold text-gray-900">
        Bedankt! Uw boeking is succesvol afgerond.
      </h1>
      <p className="mb-2 text-gray-600">
        We hebben uw betaling ontvangen en uw boeking is bevestigd. U ontvangt binnen enkele minuten
        een boekingsbevestiging per mail.
      </p>
      <p className="mb-8 text-xs text-gray-400">
        Geen e-mail ontvangen? Controleer uw spamfolder of neem contact op met{' '}
        <a href={`mailto:${organisationEmail}`} className="underline">
          {organisationEmail}
        </a>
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
  const rows = [
    { label: 'Boekingsnummer:', value: bookingNumber },
    { label: 'Reis:', value: tripName },
    { label: 'Reisdata:', value: dateRange },
    { label: 'Aantal reizigers:', value: pilgrimsCount },
    { label: 'Totaal bedrag:', value: totalAmount },
    { label: 'Betaald:', value: paidAmount },
    { label: 'Openstaand:', value: outstandingAmount },
    { label: 'Betaalmethode:', value: displayPaymentMethod },
  ];

  return (
    <div className="mx-auto mb-8 max-w-lg rounded-2xl p-8" style={{ backgroundColor }}>
      <h2 className="mb-6 text-center text-xl font-bold text-gray-900">Boekingsoverzicht</h2>
      <div className="grid grid-cols-2 gap-y-2">
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <div className="pr-4 text-right font-bold text-gray-700">{row.label}</div>
            <div className="text-left text-gray-900">{row.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SuccessInstructions() {
  return (
    <div className="mx-auto mb-8 max-w-xl space-y-1 text-center leading-relaxed text-gray-700">
      <p>Stap 1: Controleer uw gegevens in de bevestigingsmail.</p>
      <p>Stap 2: U ontvangt een mail om uw gegevens en die van uw mede-reizigers in te vullen.</p>
      <p>
        Stap 3: Een aantal dagen voor vertrek ontvangt u een mail met een link om een account aan te
        maken in onze pelgrim-app.
      </p>
    </div>
  );
}

interface ContactSectionProps {
  organisationEmail: string;
  organisationPhone: string;
}

function ContactSection({ organisationEmail, organisationPhone }: ContactSectionProps) {
  return (
    <div className="mb-12 text-gray-600">
      <p>
        Voor vragen kunt u ons mailen op{' '}
        <a href={`mailto:${organisationEmail}`} className="underline">
          {organisationEmail}
        </a>{' '}
        of bellen op{' '}
        <a href={`tel:${organisationPhone}`} className="underline">
          {organisationPhone}
        </a>
      </p>
    </div>
  );
}
