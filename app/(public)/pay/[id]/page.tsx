import { Roboto } from 'next/font/google';

import { createClient } from '@supabase/supabase-js';

import BookingNotFound from '@/components/public/BookingNotFound';
import PublicPageLayout from '@/components/public/PublicPageLayout';
import { DEFAULT_BRANDING, DEFAULT_ORG_INFO } from '@/lib/utils/public-page-defaults';

import PaymentClient from './PaymentClient';

const roboto = Roboto({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
});

interface PageProps {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<{
    status?: string;
    redirect_status?: string;
  }>;
}

// Helper function to format amount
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

export default async function PaymentPage({ params, searchParams }: PageProps) {
  const { id: paymentId } = await params;
  const searchParamsResolved = await searchParams;
  const { status, redirect_status } = searchParamsResolved;

  // Check if this is a success redirect from Stripe payment
  const isSuccessRedirect = redirect_status === 'succeeded' || status === 'success';

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error('Supabase configuration missing');
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  // Fetch payment with booking and organisation
  const { data: paymentData, error: paymentError } = await supabase
    .from('booking_payments')
    .select(
      `
      id,
      amount,
      currency,
      payment_type,
      stripe_status,
      description,
      booking_id,
      booking:bookings!inner(
        id,
        booking_number,
        organisation_id,
        booking_status,
        payment_status,
        total_amount,
        trip:trips!inner(
          id,
          reisnaam
        )
      )
    `,
    )
    .eq('id', paymentId)
    .single();

  if (paymentError || !paymentData) {
    console.error('[pay] Payment not found:', paymentError);
    return <BookingNotFound organisation={DEFAULT_ORG_INFO} branding={DEFAULT_BRANDING} />;
  }

  // Cast nested relation (Supabase infers array for joined tables)
  const booking = paymentData.booking as unknown as {
    id: string;
    booking_number: string;
    organisation_id: string;
    booking_status: string;
    payment_status: string;
    total_amount: number;
    trip: { id: string; reisnaam: string } | null;
  };

  // Get organisation with contact details
  const { data: organisation, error: orgError } = await supabase
    .from('organisaties')
    .select('id, bedrijfsnaam, adres, postcode, plaats, telefoon, email')
    .eq('id', booking.organisation_id)
    .single();

  if (orgError || !organisation) {
    console.error('[pay] Organisation not found:', orgError);
    return <BookingNotFound organisation={DEFAULT_ORG_INFO} branding={DEFAULT_BRANDING} />;
  }

  // Get organization booking settings for branding
  const { data: orgSettings } = await supabase
    .from('organization_booking_settings')
    .select(
      `
      branding_primary_color,
      branding_button_color,
      branding_background_color,
      branding_header_background_color,
      branding_logo_url,
      branding_secondary_color
    `,
    )
    .eq('organisatie_id', organisation.id)
    .maybeSingle();

  const payment = {
    ...paymentData,
    booking,
    organisation,
  };

  const primaryColor = orgSettings?.branding_primary_color || '#000000';
  const buttonColor = orgSettings?.branding_button_color || primaryColor;
  const backgroundColor = orgSettings?.branding_background_color || '#f3f4f6';
  const headerBackgroundColor = orgSettings?.branding_header_background_color || '#000000';
  const logoUrl = orgSettings?.branding_logo_url || null;
  const secondaryColor = orgSettings?.branding_secondary_color || '#ffffff';

  // Calculate total paid amount from all successful payments
  const { data: allPayments } = await supabase
    .from('booking_payments')
    .select('amount')
    .eq('booking_id', booking.id)
    .in('stripe_status', ['paid', 'succeeded'])
    .neq('payment_type', 'refund')
    .gt('amount', 0);

  const totalPaid = allPayments?.reduce((sum, p) => sum + (Number(p.amount) || 0), 0) || 0;
  const bookingTotal = booking.total_amount || 0;
  const outstandingBalance = Math.max(0, bookingTotal - totalPaid);

  // Format organisation address
  const formatAddress = () => {
    const parts = [];
    if (organisation.adres) {
      parts.push(organisation.adres);
    }
    if (organisation.postcode && organisation.plaats) {
      parts.push(`${organisation.postcode} ${organisation.plaats}`);
    } else if (organisation.postcode) {
      parts.push(organisation.postcode);
    } else if (organisation.plaats) {
      parts.push(organisation.plaats);
    }
    return parts.join('\n');
  };

  // Helper function to format currency
  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  // Helper component for blocking pages
  const BlockingPage = ({
    title,
    message,
    extraInfo,
    showWarning = false,
  }: {
    title: string;
    message: string;
    extraInfo?: string;
    showWarning?: boolean;
  }) => (
    <div className={roboto.className}>
      <PublicPageLayout
        settings={{
          branding_primary_color: buttonColor,
          branding_header_background_color: headerBackgroundColor,
          branding_background_color: backgroundColor,
          branding_logo_url: logoUrl,
        }}
        organisation={{
          bedrijfsnaam: organisation?.bedrijfsnaam || '',
          email: organisation?.email || null,
          telefoon: organisation?.telefoon || null,
        }}
        maxWidth="max-w-lg"
      >
        <div className="flex min-h-[500px] flex-col justify-center p-12 text-center">
          {/* Icoon */}
          <div className="mb-6 flex justify-center">
            {showWarning ? (
              <svg
                className="h-40 w-40 text-red-500"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            ) : (
              <div className="text-green-600">
                <svg
                  className="mx-auto h-20 w-20"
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
              </div>
            )}
          </div>

          {/* Titel */}
          <h1 className="mb-4 text-2xl font-bold text-gray-900">{title}</h1>

          {/* Uitleg */}
          <p className="mb-4 leading-relaxed text-gray-600">{message}</p>

          {/* Extra info */}
          {extraInfo && <p className="mb-4 leading-relaxed text-gray-600">{extraInfo}</p>}

          {/* Contact Informatie */}
          <div className="mt-8">
            <p className="mb-4 leading-relaxed text-gray-600">
              <span className="font-semibold text-gray-900">Hulp nodig?</span>
            </p>
            <p className="mb-4 leading-relaxed text-gray-600">
              Neem contact op met uw reisorganisatie.
            </p>
            <p className="mb-4 leading-relaxed text-gray-600">
              E-mail: {organisation?.email || 'info@umrahtravell.nl'}
            </p>
            <p className="leading-relaxed text-gray-600">
              Telefoon: {organisation?.telefoon || '02355667785'}
            </p>
          </div>
        </div>
      </PublicPageLayout>
    </div>
  );

  // Gatekeeper checks: Prevent overpayment scenarios

  // Check 1: Booking is cancelled
  if (booking.booking_status === 'cancelled') {
    return (
      <BlockingPage
        title="Betaling niet mogelijk"
        message="Deze boeking is geannuleerd. U kunt hier geen betaling meer voor verrichten."
      />
    );
  }

  // Check 2: Already fully paid
  // IMPORTANT: Don't block if this is a success redirect (user just paid successfully)
  // Only block if user is trying to access an old link when everything is already paid
  if (!isSuccessRedirect && (booking.payment_status === 'paid' || outstandingBalance <= 0)) {
    return (
      <BlockingPage
        title="Betaling reeds voldaan"
        message="Deze boeking is reeds volledig betaald. Er is geen openstaand saldo meer."
      />
    );
  }

  // Check 3: Payment link amount too high (overpayment risk)
  if (Number(paymentData.amount) > outstandingBalance && outstandingBalance > 0) {
    return (
      <BlockingPage
        title="Openstaand saldo gewijzigd"
        message={`Het bedrag van deze betaallink (${formatCurrency(Number(paymentData.amount))}) is hoger dan het huidige openstaande saldo (${formatCurrency(outstandingBalance)}).`}
        extraInfo="Vraag een nieuwe betaallink aan voor het correcte restbedrag."
        showWarning={true}
      />
    );
  }

  // Check if payment is already paid or if this is a success redirect
  if (
    payment.stripe_status === 'paid' ||
    payment.stripe_status === 'succeeded' ||
    isSuccessRedirect
  ) {
    return (
      <div className={roboto.className}>
        <PublicPageLayout
          settings={{
            branding_primary_color: buttonColor,
            branding_header_background_color: headerBackgroundColor,
            branding_background_color: backgroundColor,
            branding_logo_url: logoUrl,
          }}
          organisation={{
            bedrijfsnaam: organisation.bedrijfsnaam || '',
            email: organisation.email || null,
            telefoon: organisation.telefoon || null,
          }}
          maxWidth="max-w-lg"
        >
          <div className="flex min-h-[500px] flex-col justify-center p-12 text-center">
            <div className="mb-4 text-green-600">
              <svg
                className="mx-auto h-20 w-20"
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
            </div>
            <h1 className="mb-4 text-3xl font-bold text-gray-900">Bedankt voor uw betaling!</h1>
            <p className="text-lg leading-relaxed text-gray-600">
              We hebben uw betaling in goede orde ontvangen.
              <br />
              Nu is het aan ons om er een onvergetelijke reis van te maken. Tot snel!
            </p>
          </div>
        </PublicPageLayout>
      </div>
    );
  }

  // Payment is pending - show payment form
  return (
    <div className={roboto.className}>
      <PublicPageLayout
        settings={{
          branding_primary_color: buttonColor,
          branding_header_background_color: headerBackgroundColor,
          branding_background_color: backgroundColor,
          branding_logo_url: logoUrl,
        }}
        organisation={{
          bedrijfsnaam: payment.organisation.bedrijfsnaam || '',
          email: payment.organisation.email || null,
          telefoon: payment.organisation.telefoon || null,
        }}
        maxWidth="max-w-lg"
      >
        <div className="flex min-h-[500px] flex-col justify-center p-12 text-center">
          {/* Title */}
          <h1 className="mb-8 text-3xl font-bold text-gray-900">
            Betaalverzoek van {payment.organisation.bedrijfsnaam}
          </h1>

          {/* Payment Details */}
          <div className="mb-8 space-y-6">
            {/* Boekingsnummer */}
            {payment.booking.booking_number && (
              <div>
                <p className="mb-1 text-base text-gray-600">Boekingsnummer</p>
                <p className="text-lg text-gray-900">#{payment.booking.booking_number}</p>
              </div>
            )}

            {/* Omschrijving */}
            {payment.description && (
              <div>
                <p className="mb-1 text-base text-gray-600">Omschrijving</p>
                <p className="text-lg text-gray-900">{payment.description}</p>
              </div>
            )}

            {/* Reis */}
            {payment.booking.trip && (
              <div>
                <p className="mb-1 text-base text-gray-600">Reis</p>
                <p className="text-lg text-gray-900">{payment.booking.trip.reisnaam}</p>
              </div>
            )}

            {/* Te betalen */}
            <div>
              <p className="mb-2 text-lg text-gray-600">Te betalen</p>
              <p className="text-5xl font-bold text-gray-900">{formatAmount(payment.amount)}</p>
            </div>
          </div>

          {/* Payment Button */}
          <PaymentClient paymentId={payment.id} buttonColor={buttonColor} />
        </div>
      </PublicPageLayout>
    </div>
  );
}
