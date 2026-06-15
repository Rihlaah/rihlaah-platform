import { revalidatePath } from 'next/cache';

import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedPaymentReminder } from '@/lib/email';
import { hasRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import { findMainBooker, formatCustomerName } from './main-booker-resolver';

import type { BookingEmailResult, BookingPilgrim } from './booking-types';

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
}

async function getAuthenticatedUser(): Promise<AuthorizedUser | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();

  if (error || !authUser) {
    return null;
  }

  const { data: dbUser } = await getSupabaseAdmin()
    .from('users')
    .select('organization_id, role')
    .eq('auth_user_id', authUser.id)
    .single();

  return dbUser as AuthorizedUser | null;
}

function isAuthorizedForReminder(user: AuthorizedUser): boolean {
  return hasRole(user.role, 'organizer') || hasRole(user.role, 'admin');
}

function canAccessBooking(user: AuthorizedUser, organizationId: string): boolean {
  if (hasRole(user.role, 'admin')) {
    return true;
  }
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
    console.error('[paymentReminder] Booking fetch error:', error);
    return null;
  }
  return data as unknown as BookingForReminder;
}

async function calculateOutstandingBalance(
  bookingId: string,
  totalAmount: number,
): Promise<number> {
  const { data: payments } = await getSupabaseAdmin()
    .from('booking_payments')
    .select('amount, stripe_status')
    .eq('booking_id', bookingId)
    .in('stripe_status', ['paid', 'succeeded']);

  const paidAmount = (payments || []).reduce((sum, payment) => {
    return sum + (Number(payment.amount) || 0);
  }, 0);

  return Math.max(0, totalAmount - paidAmount);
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
    console.error('[paymentReminder] Failed to create payment record:', error);
    return undefined;
  }

  const paymentRecord = (Array.isArray(paymentResult) ? paymentResult[0] : paymentResult) as Record<
    string,
    unknown
  > | null;
  const paymentId = (paymentRecord?.payment_id || paymentRecord?.id) as string | undefined;

  if (!paymentId) {
    console.error('[paymentReminder] No payment ID returned from RPC');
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
  customerName: string;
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
    tripName: trip?.trip_name || 'Reis',
    startDate: formatDateNl(trip?.start_date ?? null),
    outstandingBalance: params.outstandingBalance,
    paymentLink,
    deadline: params.deadline,
    branding,
    organizationId: params.booking.organization_id,
  });

  if (!result.success) {
    console.error('[paymentReminder] Email send error:', result.error);
  }
  return result.success;
}

function verifyAuthorization(
  user: AuthorizedUser,
  booking: BookingForReminder,
): BookingEmailResult | null {
  if (!canAccessBooking(user, booking.organization_id)) {
    return { success: false, message: 'Je hebt geen toegang tot deze boeking.' };
  }
  if (booking.booking_status !== 'confirmed') {
    return {
      success: false,
      message: 'Alleen bevestigde boekingen kunnen een betalingsherinnering krijgen.',
    };
  }
  return null;
}

async function validateAndSendReminder(params: {
  booking: BookingForReminder;
  deadline: string;
}): Promise<BookingEmailResult> {
  const balance = await calculateOutstandingBalance(
    params.booking.id,
    Number(params.booking.total_amount),
  );
  if (balance <= 0) {
    return { success: false, message: 'Deze boeking heeft geen openstaand bedrag.' };
  }

  const mainBooker = findMainBooker(params.booking.booking_pilgrims);
  if (!mainBooker?.email) {
    return { success: false, message: 'Geen e-mailadres gevonden voor de hoofdboeker' };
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
    return { success: false, message: 'Kon de email niet versturen' };
  }

  revalidatePath(`/dashboard/organisator/boekingen/${params.booking.id}`);
  return { success: true, message: `Betalingsherinnering gestuurd naar ${mainBooker.email}` };
}

export async function sendManualPaymentReminder(
  params: SendReminderParams,
): Promise<BookingEmailResult> {
  try {
    const user = await getAuthenticatedUser();
    if (!user || !isAuthorizedForReminder(user)) {
      return { success: false, message: 'Niet geautoriseerd. Log opnieuw in.' };
    }

    const booking = await fetchBookingForReminder(params.bookingId);
    if (!booking) {
      return { success: false, message: 'Boeking niet gevonden' };
    }

    const authError = verifyAuthorization(user, booking);
    if (authError) {
      return authError;
    }

    return validateAndSendReminder({ booking, deadline: params.deadline });
  } catch (error: unknown) {
    console.error('[paymentReminder] Unexpected error:', error);
    const message =
      error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden';
    return { success: false, message, error: message };
  }
}
