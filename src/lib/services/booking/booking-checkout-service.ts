import { runWithChaosScope } from '@/lib/chaos/chaos-scope';
import { type MollieLocale, mollieLocaleOf } from '@/lib/services/payments/provider-locale';
import {
  resolveProcessorForOrganization,
  validateProcessorReady,
} from '@/lib/services/payments/resolve-processor';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { bookingReturnBaseFor } from '@/lib/utils/booking-domain-utils';

import { BookingNotFoundError, BookingRefusalError } from './booking-errors';
import { runMollieCheckout, toBookingError } from './booking-mollie-checkout';
import { assertTripNotDeparted } from './creation/bookability-guard';
import { runStripeBookingCheckout } from './stripe-session/stripe-booking-checkout';

import type { CheckoutParams, CheckoutResult } from './booking-types';
import type { StripeCheckoutInput } from '@/lib/services/payments/stripe-checkout-adapter';
import type { ProcessorName } from '@/lib/services/payments/types';

interface BookingRecord {
  id: string;
  booking_number: string;
  booking_status: string;
  payment_status: string;
  total_amount: number;
  deposit_amount: number | null;
  organization_id: string;
  payment_provider: string | null;
  created_at: string;
  trip_id: string;
}

interface OrganizationRecord {
  stripe_account_id: string | null;
  company_name: string;
  slug: string | null;
  payment_processor: string | null;
  mollie_profile_id: string | null;
  mollie_organization_id: string | null;
  mollie_can_receive_payments: boolean | null;
  mollie_methods: Record<string, string> | null;
}

type ProcessorCheckoutInput = StripeCheckoutInput & {
  organization: OrganizationRecord;
  paymentLocale?: MollieLocale;
};

export async function processCheckout(params: CheckoutParams): Promise<CheckoutResult> {
  const booking = await fetchBooking(params.bookingId);
  // Card #684: the organisation is known once the booking is loaded.
  return runWithChaosScope({ organizationId: booking.organization_id }, () =>
    checkoutBooking(params, booking),
  );
}

async function checkoutBooking(
  params: CheckoutParams,
  booking: BookingRecord,
): Promise<CheckoutResult> {
  validateBookingStatus(booking);
  validatePaymentStatus(booking);
  await assertTripNotDeparted(booking.trip_id);

  const organization = await fetchOrganization(booking.organization_id);
  const processor = resolveProcessorForOrganization(organization);
  assertProcessorReady(organization, processor);

  const paymentAmount = resolvePaymentAmount({
    paymentMethod: params.paymentMethod,
    totalAmount: booking.total_amount,
    depositAmount: booking.deposit_amount,
  });

  const customerEmail = await fetchMainBookerEmail(params.bookingId);
  const completionToken = await generateCompletionToken(params.bookingId);

  const checkoutInput: ProcessorCheckoutInput = {
    booking,
    organization,
    paymentAmount,
    customerEmail,
    returnBaseUrl: resolveReturnBaseUrl(params, organization.slug),
    paymentMethod: params.paymentMethod,
    completionToken,
    paymentLocale: params.language ? mollieLocaleOf(params.language) : undefined,
  };

  return processor === 'mollie'
    ? runMollieCheckout(checkoutInput)
    : runStripeBookingCheckout({ ...checkoutInput, bookingCreatedAt: booking.created_at });
}

function resolveReturnBaseUrl(params: CheckoutParams, organizationSlug: string | null): string {
  if (params.returnBaseUrl) {
    return params.returnBaseUrl;
  }
  return (
    bookingReturnBaseFor(params.bookingHost, organizationSlug) ??
    bookingReturnBaseFor(params.fallbackBookingHost ?? null, organizationSlug) ??
    params.baseUrl
  );
}

function assertProcessorReady(organization: OrganizationRecord, processor: ProcessorName): void {
  try {
    validateProcessorReady(organization, processor);
  } catch (error) {
    throw toBookingError(error);
  }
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
  if (booking.booking_status === 'cancelled') {
    throw new BookingRefusalError('BOOKING_CANCELLED');
  }
  if (booking.booking_status !== 'pending') {
    throw new BookingRefusalError('BOOKING_NOT_PENDING');
  }
}

const COMPLETED_PAYMENT_STATUSES = ['paid', 'deposit_paid', 'overpaid'];

function validatePaymentStatus(booking: BookingRecord): void {
  if (COMPLETED_PAYMENT_STATUSES.includes(booking.payment_status)) {
    throw new BookingRefusalError('PAYMENT_ALREADY_COMPLETED');
  }
  if (booking.payment_status !== 'unpaid') {
    throw new BookingRefusalError('BOOKING_NOT_PENDING');
  }
}

async function fetchOrganization(organizationId: string): Promise<OrganizationRecord> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('organizations')
    .select(
      'stripe_account_id, stripe_charges_enabled, company_name, slug, payment_processor, mollie_profile_id, mollie_organization_id, mollie_can_receive_payments, mollie_methods',
    )
    .eq('id', organizationId)
    .single();

  if (error || !data) {
    throw new BookingNotFoundError('Organization not found');
  }
  return data as OrganizationRecord;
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
    throw new BookingRefusalError('PAYMENT_METHOD_UNAVAILABLE');
  }
  return input.depositAmount;
}

async function fetchMainBookerEmail(bookingId: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('booking_pilgrims')
    .select('email')
    .eq('booking_id', bookingId)
    .eq('type', 'main')
    .single();

  return data?.email || null;
}

// The RPC returns a one-row table; null when it failed, so the cancel URL
// falls back to the cookie and session proofs.
export async function generateCompletionToken(bookingId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin().rpc('rpc_generate_booking_completion_token', {
    p_booking_id: bookingId,
  });
  const row = (Array.isArray(data) ? data[0] : data) as { token?: string } | null | undefined;
  return row?.token ?? null;
}
