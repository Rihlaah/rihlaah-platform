import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type Stripe from 'stripe';

// ── Types ───────────────────────────────────────────────────────────────

interface BookingForCheckout {
  id: string;
  booking_number: string;
  booking_status: string;
  payment_status: string;
  payment_provider: string | null;
  organization_id: string;
  total_amount: number;
  deposit_amount: number | null;
}

interface OrganizationForCheckout {
  stripe_account_id: string | null;
  company_name: string | null;
}

interface CheckoutParams {
  bookingId: string;
  paymentMethod: string | undefined;
  baseUrl: string;
  stripe: Stripe;
}

interface CheckoutResult {
  url: string | null;
  sessionId: string;
}

// ── Constants ────────────────────────────────────────────────────────────

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

const PLATFORM_FEE_RATE = 0.03;

// ── Error Classes ───────────────────────────────────────────────────────

export class CheckoutValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'CheckoutValidationError';
    this.statusCode = statusCode;
  }
}

// ── Data Access ─────────────────────────────────────────────────────────

async function fetchBooking(bookingId: string): Promise<BookingForCheckout> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.from('bookings').select('*').eq('id', bookingId).single();

  if (error || !data) {
    throw new CheckoutValidationError('Booking not found', HTTP_NOT_FOUND);
  }
  return data as BookingForCheckout;
}

function validateBookingStatus(booking: BookingForCheckout): void {
  if (booking.booking_status !== 'pending') {
    throw new CheckoutValidationError(
      `Booking is not in pending status (current: ${booking.booking_status})`,
      HTTP_CONFLICT,
    );
  }
  if (booking.payment_status !== 'unpaid') {
    throw new CheckoutValidationError(
      `Payment already initiated or completed (current: ${booking.payment_status})`,
      HTTP_CONFLICT,
    );
  }
}

async function fetchOrganization(organizationId: string): Promise<OrganizationForCheckout> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('organizations')
    .select('stripe_account_id, company_name')
    .eq('id', organizationId)
    .single();

  if (error || !data) {
    throw new CheckoutValidationError('Organization not found', HTTP_NOT_FOUND);
  }
  if (!data.stripe_account_id) {
    throw new CheckoutValidationError(
      'Organization does not have a Stripe account configured',
      HTTP_BAD_REQUEST,
    );
  }
  return data as OrganizationForCheckout;
}

function resolvePaymentAmount(
  booking: BookingForCheckout,
  paymentMethod: string | undefined,
): number {
  if (paymentMethod === 'deposit' && booking.deposit_amount) {
    return booking.deposit_amount;
  }
  if (paymentMethod === 'deposit' && !booking.deposit_amount) {
    throw new CheckoutValidationError(
      'Deposit payment is not available for this booking',
      HTTP_BAD_REQUEST,
    );
  }
  return booking.total_amount;
}

async function fetchMainBookerEmail(bookingId: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('booking_pilgrims')
    .select('email')
    .eq('booking_id', bookingId)
    .eq('is_main_booker', true)
    .single();

  return data?.email || null;
}

async function generateCompletionToken(bookingId: string): Promise<void> {
  try {
    const supabase = getSupabaseAdmin();
    await supabase.rpc('rpc_generate_booking_completion_token', { p_booking_id: bookingId });
  } catch (tokenError) {
    console.error('[booking/checkout] Error generating completion token:', tokenError);
  }
}

// ── Payment Method Mapping ──────────────────────────────────────────────

type StripePaymentMethodType = Stripe.Checkout.SessionCreateParams.PaymentMethodType;

function resolveStripePaymentMethods(paymentProvider: string | null): StripePaymentMethodType[] {
  const providerKey = (paymentProvider || '').toLowerCase().trim();

  switch (providerKey) {
    case 'ideal':
      return ['ideal'];
    case 'bancontact':
      return ['bancontact'];
    case 'credit_card':
    case 'credit_debit':
    case 'creditcard':
    case 'card':
      return ['card'];
    default:
      return ['card', 'ideal', 'bancontact'];
  }
}

// ── Stripe Session ──────────────────────────────────────────────────────

interface CreateSessionParams {
  stripe: Stripe;
  booking: BookingForCheckout;
  organization: OrganizationForCheckout;
  paymentAmount: number;
  paymentMethodTypes: StripePaymentMethodType[];
  customerEmail: string | null;
  baseUrl: string;
  paymentMethod: string | undefined;
}

async function createStripeSession(params: CreateSessionParams): Promise<CheckoutResult> {
  const { stripe, booking, organization, paymentAmount } = params;
  const applicationFeeAmount = Math.round(paymentAmount * PLATFORM_FEE_RATE);

  const session = await stripe.checkout.sessions.create(
    {
      payment_method_types: params.paymentMethodTypes,
      payment_intent_data: { application_fee_amount: applicationFeeAmount },
      line_items: [buildLineItem(booking, organization, paymentAmount)],
      mode: 'payment',
      success_url: `${params.baseUrl}/booking/success?booking_id=${booking.id}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${params.baseUrl}/booking/cancel?booking_id=${booking.id}`,
      customer_email: params.customerEmail || undefined,
      metadata: buildSessionMetadata(booking, params.paymentMethod),
    },
    { stripeAccount: organization.stripe_account_id! },
  );

  return { url: session.url, sessionId: session.id };
}

function buildLineItem(
  booking: BookingForCheckout,
  organization: OrganizationForCheckout,
  paymentAmount: number,
): Stripe.Checkout.SessionCreateParams.LineItem {
  return {
    price_data: {
      currency: 'eur',
      product_data: {
        name: `Boeking ${booking.booking_number}`,
        description: `Boeking voor ${organization.company_name || 'organization'}`,
      },
      unit_amount: Math.round(paymentAmount * 100),
    },
    quantity: 1,
  };
}

function buildSessionMetadata(
  booking: BookingForCheckout,
  paymentMethod: string | undefined,
): Record<string, string> {
  return {
    booking_id: booking.id,
    booking_number: booking.booking_number,
    organization_id: booking.organization_id,
    payment_method: paymentMethod || 'full',
  };
}

// ── Orchestrator ────────────────────────────────────────────────────────

export async function processCheckout(params: CheckoutParams): Promise<CheckoutResult> {
  const { bookingId, paymentMethod, baseUrl, stripe } = params;

  const booking = await fetchBooking(bookingId);
  validateBookingStatus(booking);

  const organization = await fetchOrganization(booking.organization_id);
  const paymentAmount = resolvePaymentAmount(booking, paymentMethod);
  const customerEmail = await fetchMainBookerEmail(bookingId);

  await generateCompletionToken(bookingId);

  const paymentMethodTypes = resolveStripePaymentMethods(booking.payment_provider);

  return createStripeSession({
    stripe,
    booking,
    organization,
    paymentAmount,
    paymentMethodTypes,
    customerEmail,
    baseUrl,
    paymentMethod,
  });
}
