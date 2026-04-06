import { DEFAULT_BRANDING } from '@/lib/constants/branding';
import { sendBrandedBookingConfirmation } from '@/lib/email';
import { generateBookingLines } from '@/lib/services/booking/booking-lines-service';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import {
  calculatePaymentSummary,
  fetchSuccessfulPayments,
  resolveDepositInfo,
} from '@/lib/services/payment/payment-calculation-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { BookingLine } from '@/emails/BookingConfirmationEmail';
import type { EmailBranding } from '@/emails/EmailLayout';

interface ConfirmationInput {
  bookingId: string;
  token: string;
  organisationId: string;
  branding?: Partial<EmailBranding>;
}

interface BookingData {
  id: string;
  booking_number: string;
  total_amount: number;
  deposit_amount: number | null;
  discount_amount: number | null;
  discount_code_id: string | null;
  payment_status: string;
  payment_method: string;
  payment_provider: string;
  room_selection: unknown;
  extras_selection: unknown;
  trip: unknown;
  discount_code: unknown;
}

interface TripInfo {
  id: string;
  reisnaam: string;
  startdatum: string;
  einddatum: string;
}

interface PilgrimRecord {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  type: string;
  person_type_label: string | null;
  preferred_roomtype: string | null;
}

async function fetchBookingWithRelations(bookingId: string, organisationId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      `id, booking_number, total_amount, deposit_amount, discount_amount, discount_code_id,
       payment_status, payment_method, payment_provider, room_selection, extras_selection,
       trip:trips!left(id, reisnaam, startdatum, einddatum),
       discount_code:discount_codes!bookings_discount_code_id_fkey(code)`,
    )
    .eq('id', bookingId)
    .eq('organisation_id', organisationId)
    .single();

  if (error || !data) {
    return null;
  }
  return data as unknown as BookingData;
}

async function fetchBookingPilgrims(bookingId: string): Promise<PilgrimRecord[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select('id, first_name, last_name, email, type, person_type_label, preferred_roomtype')
    .eq('booking_id', bookingId);

  if (error) {
    console.error('[confirmation] Error fetching pilgrims:', error);
  }
  return (data || []) as PilgrimRecord[];
}

function findMainBooker(pilgrims: PilgrimRecord[]): PilgrimRecord | undefined {
  return pilgrims.find((pilgrim) => pilgrim.type === 'main');
}

function resolveBranding(provided: Partial<EmailBranding> | undefined): EmailBranding | null {
  if (!provided || typeof provided !== 'object') {
    return null;
  }
  return {
    logoUrl: provided.logoUrl || DEFAULT_BRANDING.logoUrl,
    headerBackgroundColor: provided.headerBackgroundColor || DEFAULT_BRANDING.headerBackgroundColor,
    buttonColor: provided.buttonColor || DEFAULT_BRANDING.buttonColor,
    companyName: provided.companyName || DEFAULT_BRANDING.companyName,
    companyEmail: provided.companyEmail || DEFAULT_BRANDING.companyEmail,
    companyPhone: provided.companyPhone || DEFAULT_BRANDING.companyPhone,
  };
}

async function fetchOrFallbackBranding(
  organisationId: string,
  providedBranding?: Partial<EmailBranding>,
): Promise<EmailBranding> {
  const resolved = resolveBranding(providedBranding);
  if (resolved) {
    return resolved;
  }
  const { branding } = await getOrganizationBranding(organisationId);
  return branding;
}

function addDiscountLine(lines: BookingLine[], booking: BookingData): void {
  const discountAmount = booking.discount_amount ? Number(booking.discount_amount) : 0;
  if (discountAmount <= 0) {
    return;
  }

  const discountCode = (booking.discount_code as { code?: string } | null)?.code;
  const description = discountCode ? `Korting: ${discountCode}` : 'Korting';

  lines.push({
    description,
    quantity: 1,
    unitPrice: -discountAmount,
    total: -discountAmount,
  });
}

function formatDateNl(date: string | null | undefined): string {
  if (!date) {
    return 'Niet opgegeven';
  }
  return new Intl.DateTimeFormat('nl-NL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(date));
}

function formatCustomerName(booker: PilgrimRecord): string {
  if (booker.first_name && booker.last_name) {
    return `${booker.first_name} ${booker.last_name}`;
  }
  return booker.first_name || 'Geachte klant';
}

function buildPortalLink(token: string): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://app.rihlaah.com';
  return `${siteUrl}/booking/complete-profile?token=${token}`;
}

function isCashProvider(provider: string): boolean {
  return provider === 'cash' || provider === 'contant';
}

function buildBookingLines(
  booking: BookingData,
  pilgrims: PilgrimRecord[],
  tripName: string,
): BookingLine[] {
  const lines = generateBookingLines(
    pilgrims,
    booking.room_selection as Parameters<typeof generateBookingLines>[1],
    booking.extras_selection as Parameters<typeof generateBookingLines>[2],
  );

  if (lines.length === 0) {
    lines.push({
      description: `${tripName} - Reizigers`,
      quantity: pilgrims.length || 1,
    });
  }

  addDiscountLine(lines, booking);
  return lines;
}

async function calculatePaymentDetails(booking: BookingData, bookingId: string) {
  const totalAmount = Number(booking.total_amount) || 0;
  const isCash = isCashProvider(booking.payment_provider);
  const payments = await fetchSuccessfulPayments(bookingId);
  const { totalPaid, outstandingBalance } = calculatePaymentSummary(payments, totalAmount);
  const { depositAmount, outstandingAmount } = resolveDepositInfo({
    payments,
    totalAmount,
    bookingDepositAmount: booking.deposit_amount,
    paymentMethod: booking.payment_method || 'full',
    isCashPayment: isCash,
  });

  return { totalAmount, totalPaid, outstandingBalance, depositAmount, outstandingAmount, isCash };
}

interface ConfirmationResult {
  success: boolean;
  email?: string;
  error?: string;
}

async function fetchConfirmationData(input: ConfirmationInput) {
  const booking = await fetchBookingWithRelations(input.bookingId, input.organisationId);
  if (!booking) {
    return { error: 'Booking not found' as const };
  }

  const pilgrims = await fetchBookingPilgrims(input.bookingId);
  const mainBooker = findMainBooker(pilgrims);

  if (!mainBooker?.email) {
    return { error: 'Main booker email not found' as const };
  }

  return { booking, pilgrims, mainBooker };
}

export async function sendBookingConfirmation(
  input: ConfirmationInput,
): Promise<ConfirmationResult> {
  const data = await fetchConfirmationData(input);
  if ('error' in data) {
    return { success: false, error: data.error };
  }

  const { booking, pilgrims, mainBooker } = data;
  const trip = booking.trip as unknown as TripInfo | null;
  const tripName = trip?.reisnaam || 'Reis';

  const branding = await fetchOrFallbackBranding(input.organisationId, input.branding);
  const lines = buildBookingLines(booking, pilgrims, tripName);
  const payment = await calculatePaymentDetails(booking, input.bookingId);

  const emailResult = await sendBrandedBookingConfirmation({
    to: mainBooker.email,
    customerName: formatCustomerName(mainBooker),
    bookingNumber: booking.booking_number,
    tripName,
    startDate: formatDateNl(trip?.startdatum),
    endDate: formatDateNl(trip?.einddatum),
    lines,
    ...payment,
    isCashPayment: payment.isCash,
    portalLink: buildPortalLink(input.token),
    branding,
    ccOrganisation: true,
    organisationId: input.organisationId,
  });

  if (!emailResult.success) {
    console.error('[confirmation] Failed to send email:', emailResult.error);
    return { success: false, error: 'Failed to send email' };
  }

  return { success: true, email: mainBooker.email };
}
