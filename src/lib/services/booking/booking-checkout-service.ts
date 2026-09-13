import Stripe from 'stripe';

import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { bookingReturnBaseFor } from '@/lib/utils/booking-domain-utils';

import {
  BookingConfigError,
  BookingConflictError,
  BookingNotFoundError,
  BookingValidationError,
} from './booking-errors';

import type { CheckoutParams, CheckoutResult } from './booking-types';

const APPLICATION_FEE_PERCENTAGE = 0;

let stripeClient: Stripe | null = null;

function getStripe(): Stripe {
  if (stripeClient) {
    return stripeClient;
  }
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new BookingConfigError('Stripe is not configured');
  }
  stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2026-07-29.dahlia',
  });
  return stripeClient;
}

interface BookingRecord {
  id: string;
  booking_number: string;
  booking_status: string;
  payment_status: string;
  total_amount: number;
  deposit_amount: number | null;
  organization_id: string;
  payment_provider: string | null;
}

interface OrganizationRecord {
  stripe_account_id: string | null;
  company_name: string;
  slug: string | null;
}

export async function processCheckout(params: CheckoutParams): Promise<CheckoutResult> {
  const stripe = getStripe();
  const booking = await fetchBooking(params.bookingId);

  validateBookingStatus(booking);
  validatePaymentStatus(booking);

  const organization = await fetchOrganization(booking.organization_id);
  validateStripeAccount(organization);

  const paymentAmount = resolvePaymentAmount({
    paymentMethod: params.paymentMethod,
    totalAmount: booking.total_amount,
    depositAmount: booking.deposit_amount,
  });

  const customerEmail = await fetchMainBookerEmail(params.bookingId);
  await generateCompletionToken(params.bookingId);

  const paymentMethodTypes = resolvePaymentMethodTypes(booking.payment_provider);

  const session = await createStripeSession({
    stripe,
    booking,
    organization,
    paymentAmount,
    paymentMethodTypes,
    customerEmail,
    returnBaseUrl: bookingReturnBaseFor(params.bookingHost, organization.slug) ?? params.baseUrl,
    paymentMethod: params.paymentMethod,
  });

  return { url: session.url, session_id: session.id };
}

async function fetchBooking(bookingId: string): Promise<BookingRecord> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.from('bookings').select('*').eq('id', bookingId).single();

  if (error || !data) {
    throw new BookingNotFoundError('Booking not found');
  }
  return data as BookingRecord;
}

function validateBookingStatus(booking: BookingRecord): void {
  if (booking.booking_status !== 'pending') {
    throw new BookingConflictError(
      `Booking is not in pending status (current: ${booking.booking_status})`,
    );
  }
}

function validatePaymentStatus(booking: BookingRecord): void {
  if (booking.payment_status !== 'unpaid') {
    throw new BookingConflictError(
      `Payment already initiated or completed (current: ${booking.payment_status})`,
    );
  }
}

async function fetchOrganization(organizationId: string): Promise<OrganizationRecord> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('organizations')
    .select('stripe_account_id, company_name, slug')
    .eq('id', organizationId)
    .single();

  if (error || !data) {
    throw new BookingNotFoundError('Organization not found');
  }
  return data as OrganizationRecord;
}

function validateStripeAccount(organization: OrganizationRecord): void {
  if (!organization.stripe_account_id) {
    throw new BookingValidationError('Organization does not have a Stripe account configured');
  }
}

function resolvePaymentAmount(input: {
  paymentMethod: string | undefined;
  totalAmount: number;
  depositAmount: number | null;
}): number {
  if (input.paymentMethod !== 'deposit') {
    return input.totalAmount;
  }
  if (!input.depositAmount) {
    throw new BookingValidationError('Deposit payment is not available for this booking');
  }
  return input.depositAmount;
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
  const supabase = getSupabaseAdmin();
  await supabase.rpc('rpc_generate_booking_completion_token', {
    p_booking_id: bookingId,
  });
}

type StripePaymentMethodType = Stripe.Checkout.SessionCreateParams.PaymentMethodType;

function resolvePaymentMethodTypes(paymentProvider: string | null): StripePaymentMethodType[] {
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

interface CreateStripeSessionInput {
  stripe: Stripe;
  booking: BookingRecord;
  organization: OrganizationRecord;
  paymentAmount: number;
  paymentMethodTypes: StripePaymentMethodType[];
  customerEmail: string | null;
  // Already org-scoped or custom-domain-branded where applicable — the
  // /booking/... suffix is appended verbatim (see bookingReturnBaseFor).
  returnBaseUrl: string;
  paymentMethod: string | undefined;
}

async function createStripeSession(
  input: CreateStripeSessionInput,
): Promise<Stripe.Checkout.Session> {
  return input.stripe.checkout.sessions.create(buildStripeSessionParams(input), {
    stripeAccount: input.organization.stripe_account_id!,
  });
}

function buildStripeSessionParams(
  input: CreateStripeSessionInput,
): Stripe.Checkout.SessionCreateParams {
  return {
    payment_method_types: input.paymentMethodTypes,
    payment_intent_data: {
      application_fee_amount: Math.round(input.paymentAmount * APPLICATION_FEE_PERCENTAGE),
    },
    line_items: [buildLineItem(input)],
    mode: 'payment',
    success_url: `${input.returnBaseUrl}/booking/success?booking_id=${input.booking.id}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${input.returnBaseUrl}/booking/cancel?booking_id=${input.booking.id}`,
    customer_email: input.customerEmail || undefined,
    metadata: buildSessionMetadata(input),
  };
}

function buildLineItem(
  input: CreateStripeSessionInput,
): Stripe.Checkout.SessionCreateParams.LineItem {
  return {
    price_data: {
      currency: 'eur',
      product_data: {
        name: `Boeking ${input.booking.booking_number}`,
        description: `Boeking voor ${input.organization.company_name || 'organization'}`,
      },
      unit_amount: Math.round(input.paymentAmount * 100),
    },
    quantity: 1,
  };
}

function buildSessionMetadata(input: CreateStripeSessionInput): Record<string, string> {
  return {
    booking_id: input.booking.id,
    booking_number: input.booking.booking_number,
    organization_id: input.booking.organization_id,
    payment_method: input.paymentMethod || 'full',
  };
}
