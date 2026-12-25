import { revalidatePath } from 'next/cache';

import { getOrganizationBranding } from '@/lib/actions/branding';
import { resolveOrganizerCaller } from '@/lib/auth/organizer-caller';
import { canActAsOrganizer } from '@/lib/auth/platform-access';
import { sendBrandedPaymentReminder } from '@/lib/email';
import { dutchText } from '@/lib/i18n/dutch-text';
import { fetchBookingBalance } from '@/lib/services/booking/booking-balance-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import { findMainBooker, formatCustomerName } from './main-booker-resolver';

import type { BookingEmailResult, BookingPilgrim } from './booking-types';
import type { Translate } from '@/lib/i18n/translate';

interface AuthorizedUser {
  organization_id: string | null;
  role: string[] | null;
}

interface BookingForReminder {
  id: string;
  booking_number: string;
  booking_status: string;
  total_amount: number;
  organization_id: string;
  trip: unknown;
  booking_pilgrims: BookingPilgrim[] | null;
}

interface TripInfo {
  id: string;
  trip_name: string;
  start_date: string;
}

interface SendReminderParams {
  bookingId: string;
  deadline: string;
  /** The answer in the language of the request (namespace bookings.actions); Dutch by default. */
  translate?: Translate;
}

async function getAuthenticatedUser(organizationId?: string): Promise<AuthorizedUser | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();

  if (error || !authUser) {
    return null;
  }

  const caller = await resolveOrganizerCaller(supabase, authUser.id, organizationId);
  if (!caller) {
    return null;
  }
  return { organization_id: caller.organizationId, role: caller.roles };
}

function isAuthorizedForReminder(user: AuthorizedUser): boolean {
  return canActAsOrganizer(user.role);
}

function canAccessBooking(user: AuthorizedUser, organizationId: string): boolean {
  return user.organization_id === organizationId;
}

async function fetchBookingForReminder(bookingId: string): Promise<BookingForReminder | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      `id, booking_number, booking_status, total_amount, organization_id,
       trip:trips!left(id, trip_name, start_date),
       booking_pilgrims(id, first_name, last_name, email, type)`,
    )
    .eq('id', bookingId)
    .single();

  if (error || !data) {
    return null;
  }
  return data as unknown as BookingForReminder;
}

// Open amount straight from booking_balance; null when it cannot be read.
async function calculateOutstandingBalance(bookingId: string): Promise<number | null> {
  const bookingBalance = await fetchBookingBalance(bookingId);
  return bookingBalance ? Math.max(0, bookingBalance.balance) : null;
}

async function fetchPendingPaymentLink(
  bookingId: string,
  amount: number,
): Promise<string | undefined> {
  const { data } = await getSupabaseAdmin()
    .from('booking_payments')
    .select('payment_link')
    .eq('booking_id', bookingId)
    .eq('stripe_status', 'pending')
    .eq('amount', amount)
    .not('payment_link', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  return data?.payment_link || undefined;
}

async function createPaymentLinkForReminder(
  bookingId: string,
  amount: number,
): Promise<string | undefined> {
  const supabase = getSupabaseAdmin();

  const { data: paymentResult, error } = await (
    supabase as unknown as {
      rpc: (
        fn: string,
        params: Record<string, unknown>,
      ) => Promise<{ data: unknown; error: unknown }>;
    }
  ).rpc('rpc_create_organizer_payment', {
    p_booking_id: bookingId,
    p_amount: amount,
    p_payment_type: 'remainder',
    p_payment_provider: 'link',
    p_stripe_status: 'pending',
    p_description: 'Betalingsherinnering',
    p_payment_link: null,
  });

  if (error || !paymentResult) {
    return undefined;
  }

  const paymentRecord = (Array.isArray(paymentResult) ? paymentResult[0] : paymentResult) as Record<
    string,
    unknown
  > | null;
  const paymentId = (paymentRecord?.payment_id || paymentRecord?.id) as string | undefined;

  if (!paymentId) {
    return undefined;
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://rihlaah.nl';
  const paymentLink = `${siteUrl}/pay/${paymentId}`;

  await supabase.from('booking_payments').update({ payment_link: paymentLink }).eq('id', paymentId);

  return paymentLink;
}

export async function resolvePaymentLink(
  bookingId: string,
  amount: number,
): Promise<string | undefined> {
  const existing = await fetchPendingPaymentLink(bookingId, amount);
  if (existing) {
    return existing;
  }
  return createPaymentLinkForReminder(bookingId, amount);
}

function formatDateNl(dateString: string | null): string {
  if (!dateString) {
    return 'Onbekend';
  }
  return new Date(dateString).toLocaleDateString('nl-NL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatCurrencyEur(amount: number): string {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount);
}

function castTripInfo(trip: unknown): TripInfo | null {
  return trip as TripInfo | null;
}

async function sendReminderEmail(params: {
  booking: BookingForReminder;
  mainBookerEmail: string;
  customerName: string | null;
  outstandingBalance: string;
  outstandingAmount: number;
  deadline: string;
}): Promise<boolean> {
  const trip = castTripInfo(params.booking.trip);
  const paymentLink = await resolvePaymentLink(params.booking.id, params.outstandingAmount);
  const { branding } = await getOrganizationBranding(params.booking.organization_id);

  const result = await sendBrandedPaymentReminder({
    to: params.mainBookerEmail,
    customerName: params.customerName,
    bookingNumber: params.booking.booking_number,
    tripName: trip?.trip_name || null,
    startDate: formatDateNl(trip?.start_date ?? null),
    startDateIso: trip?.start_date,
    outstandingBalance: params.outstandingBalance,
    outstandingAmount: params.outstandingAmount,
    paymentLink,
    deadline: params.deadline,
    branding,
    organizationId: params.booking.organization_id,
  });

  return result.success;
}

function verifyAuthorization(
  user: AuthorizedUser,
  booking: BookingForReminder,
  translate: Translate,
): BookingEmailResult | null {
  if (!canAccessBooking(user, booking.organization_id)) {
    return { success: false, message: translate('reminderNoAccess') };
  }
  if (booking.booking_status !== 'confirmed') {
    return { success: false, message: translate('reminderConfirmedOnly') };
  }
  return null;
}

async function validateAndSendReminder(params: {
  booking: BookingForReminder;
  deadline: string;
  translate: Translate;
}): Promise<BookingEmailResult> {
  const { translate } = params;
  const balance = await calculateOutstandingBalance(params.booking.id);
  if (balance === null) {
    return { success: false, message: translate('reminderOutstandingUnknown') };
  }
  if (balance <= 0) {
    return { success: false, message: translate('reminderNothingOutstanding') };
  }

  const mainBooker = findMainBooker(params.booking.booking_pilgrims);
  if (!mainBooker?.email) {
    return { success: false, message: translate('noMainBookerEmail') };
  }

  const sent = await sendReminderEmail({
    booking: params.booking,
    mainBookerEmail: mainBooker.email,
    customerName: formatCustomerName(mainBooker),
    outstandingBalance: formatCurrencyEur(balance),
    outstandingAmount: balance,
    deadline: params.deadline,
  });

  if (!sent) {
    return { success: false, message: translate('emailFailed') };
  }

  revalidatePath(`/dashboard/organisator/boekingen/${params.booking.id}`);
  return { success: true, message: translate('reminderSent', { email: mainBooker.email }) };
}

export async function sendManualPaymentReminder(
  params: SendReminderParams,
): Promise<BookingEmailResult> {
  const translate = params.translate ?? dutchText('bookings.actions');
  try {
    const booking = await fetchBookingForReminder(params.bookingId);
    const user = await getAuthenticatedUser(booking?.organization_id);
    if (!user || !isAuthorizedForReminder(user)) {
      return { success: false, message: translate('reminderNotAuthorized') };
    }

    if (!booking) {
      return { success: false, message: translate('bookingNotFound') };
    }

    const authError = verifyAuthorization(user, booking, translate);
    if (authError) {
      return authError;
    }

    return validateAndSendReminder({ booking, deadline: params.deadline, translate });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : translate('unexpected');
    return { success: false, message, error: message };
  }
}
