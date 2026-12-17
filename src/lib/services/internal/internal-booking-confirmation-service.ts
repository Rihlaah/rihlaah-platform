import { DEFAULT_BRANDING, normalizeColor } from '@/lib/constants/branding';
import { sendBrandedBookingConfirmation } from '@/lib/email';
import { fetchPersonTypesForTrip } from '@/lib/repositories/person-type-settings-repository';
import {
  buildBookingLines,
  resolveBookingPersonTypes,
} from '@/lib/services/booking/booking-line-builder';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import {
  calculateOfficeDeposit,
  type OfficeDeposit,
  resolveDepositPercentage,
} from '@/lib/utils/office-payment-deposit';

import {
  type AttachmentResolution,
  reportAttachmentFailure,
  resolveBookingConfirmationAttachment,
} from './booking-confirmation-attachment';
import {
  InternalEmailError,
  InternalNotFoundError,
  InternalValidationError,
} from './internal-service-errors';

import type { BookingLine as ConfirmationLine } from '@/emails/BookingConfirmationEmail';
import type { EmailBranding } from '@/emails/EmailLayout';
import type { BookingLine } from '@/lib/services/booking/booking-line-builder';
import type { PersonTypeConfig } from '@/lib/types/person-type';

// -----------------------------------------------------------
// Types
// -----------------------------------------------------------

interface BookingConfirmationInput {
  bookingId: string;
  token: string;
  organizationId: string;
  branding?: Partial<EmailBranding>;
}

interface TripRecord {
  id: string;
  trip_name: string;
  start_date: string;
  end_date: string;
}

interface PilgrimRecord {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  type: string;
  person_type_label: string | null;
  preferred_roomtype: string | null;
}

interface RoomSelectionItem {
  room_type_label: string;
  unit_price_per_person: number;
  quantity?: number;
}

interface ExtraSelectionItem {
  name?: string;
  extra_name?: string;
  quantity?: number;
  unit_price?: number;
  price_per_person?: number;
  total_price?: number;
}

interface PaymentRecord {
  amount: number;
  stripe_status: string | null;
  payment_provider: string | null;
}

interface BookingConfirmationResult {
  success: boolean;
  email: string;
}

// -----------------------------------------------------------
// Admin secret verification
// -----------------------------------------------------------

// -----------------------------------------------------------
// Booking data fetching
// -----------------------------------------------------------

async function fetchBookingWithTrip(params: { bookingId: string; organizationId: string }) {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      `
      id, booking_number, total_amount, deposit_amount,
      discount_amount, discount_code_id, payment_status,
      payment_method, payment_provider, room_selection,
      extras_selection, person_types_snapshot,
      trip:trips!left(id, trip_name, start_date, end_date),
      discount_code:discount_codes!bookings_discount_code_id_fkey(code)
    `,
    )
    .eq('id', params.bookingId)
    .eq('organization_id', params.organizationId)
    .single();

  if (error || !data) {
    console.error('[internal-booking-confirmation-service] booking lookup failed:', error);
    throw new InternalNotFoundError('Booking not found');
  }
  return data;
}

async function fetchBookingPilgrims(bookingId: string): Promise<PilgrimRecord[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select('id, first_name, last_name, email, type, person_type_label, preferred_roomtype')
    .eq('booking_id', bookingId);

  if (error) {
    return [];
  }
  return (data ?? []) as PilgrimRecord[];
}

function findMainBooker(pilgrims: PilgrimRecord[]): PilgrimRecord {
  const main = pilgrims.find((pilgrim) => pilgrim.type === 'main');
  if (!main?.email) {
    throw new InternalValidationError('Main booker email not found');
  }
  return main;
}

// -----------------------------------------------------------
// Booking lines generation
// -----------------------------------------------------------

function describeBookingLine(line: BookingLine): string {
  return line.roomType ? `${line.label} - ${line.roomType}` : line.label;
}

function toConfirmationLine(line: BookingLine): ConfirmationLine {
  return {
    description: describeBookingLine(line),
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    total: line.lineTotal,
  };
}

function buildExtrasLines(extras: ExtraSelectionItem[] | undefined): ConfirmationLine[] {
  if (!extras || !Array.isArray(extras)) {
    return [];
  }

  return extras.map((extra) => {
    const typedName = extra.name || extra.extra_name;
    const quantity = extra.quantity || 1;
    const unitPrice = extra.unit_price || extra.price_per_person || 0;
    const total = extra.total_price || quantity * unitPrice;
    const unnamed = typedName ? {} : { kind: 'unnamedExtra' as const };
    return { description: typedName || 'Extra', quantity, unitPrice, total, ...unnamed };
  });
}

function generateBookingLines(params: {
  pilgrims: PilgrimRecord[];
  roomSelection: RoomSelectionItem[] | undefined;
  extrasSelection: ExtraSelectionItem[] | undefined;
  personTypes: PersonTypeConfig[];
}): ConfirmationLine[] {
  if (params.pilgrims.length === 0) {
    return [];
  }

  const lines = buildBookingLines({
    pilgrims: params.pilgrims,
    roomSelection: params.roomSelection ?? [],
    personTypes: params.personTypes,
  }).map(toConfirmationLine);
  const extrasLines = buildExtrasLines(params.extrasSelection);

  return [...lines, ...extrasLines];
}

// -----------------------------------------------------------
// Discount line
// -----------------------------------------------------------

function buildDiscountLine(params: {
  discountAmount: number;
  discountCode: { code: string } | null;
}): ConfirmationLine | null {
  if (params.discountAmount <= 0) {
    return null;
  }
  const code = params.discountCode?.code;
  const label = code ? `Korting: ${code}` : 'Korting';

  return {
    description: label,
    quantity: 1,
    unitPrice: -params.discountAmount,
    total: -params.discountAmount,
    kind: 'discount',
    reference: code || undefined,
  };
}

// -----------------------------------------------------------
// Payment calculation
// -----------------------------------------------------------

async function fetchSuccessfulPayments(bookingId: string): Promise<PaymentRecord[]> {
  const { data } = await getSupabaseAdmin()
    .from('booking_payments')
    .select('amount, stripe_status, payment_provider')
    .eq('booking_id', bookingId)
    .or(
      'stripe_status.in.(paid,succeeded),payment_provider.eq.cash,payment_provider.eq.contant,payment_provider.eq.imported',
    );

  return (data ?? []) as PaymentRecord[];
}

function calculatePaymentAmounts(params: {
  payments: PaymentRecord[];
  totalAmount: number;
  depositAmount: number | null;
  paymentMethod: string;
  isCashPayment: boolean;
}) {
  const totalPaid = params.payments.reduce(
    (sum, payment) => sum + (Number(payment.amount) || 0),
    0,
  );
  const outstandingBalance = Math.max(0, params.totalAmount - totalPaid);

  let finalDepositAmount: number | undefined;
  let outstandingAmount: number | undefined;

  if (params.payments.length > 0) {
    outstandingAmount = outstandingBalance > 0 ? outstandingBalance : undefined;
  } else if (params.paymentMethod === 'deposit' && params.depositAmount && !params.isCashPayment) {
    finalDepositAmount = params.depositAmount;
    outstandingAmount = params.totalAmount - params.depositAmount;
  }

  return { totalPaid, outstandingBalance, finalDepositAmount, outstandingAmount };
}

// -----------------------------------------------------------
// Office payment deposit
// -----------------------------------------------------------

// Read at send time on purpose: a resent email shows the percentage that is
// valid now, not the one at booking time.
async function resolveOfficeDeposit(params: {
  organizationId: string;
  tripId: string | undefined;
  totalAmount: number;
  isCashPayment: boolean;
}): Promise<OfficeDeposit | null> {
  if (!params.isCashPayment) {
    return null;
  }
  const supabase = getSupabaseAdmin();
  const [tripSettings, organizationSettings] = await Promise.all([
    params.tripId
      ? supabase
          .from('trip_booking_settings')
          .select('deposit_percentage')
          .eq('trip_id', params.tripId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from('organization_booking_settings')
      .select('deposit_percentage_default')
      .eq('organization_id', params.organizationId)
      .maybeSingle(),
  ]);
  const percentage = resolveDepositPercentage({
    trip: tripSettings.data?.deposit_percentage,
    organizationDefault: organizationSettings.data?.deposit_percentage_default,
  });
  return calculateOfficeDeposit({ totalAmount: params.totalAmount, percentage });
}

// -----------------------------------------------------------
// Branding
// -----------------------------------------------------------

function buildBrandingFromProvided(provided: Partial<EmailBranding>): EmailBranding {
  return {
    logoUrl: provided.logoUrl || DEFAULT_BRANDING.logoUrl,
    headerBackgroundColor: provided.headerBackgroundColor || DEFAULT_BRANDING.headerBackgroundColor,
    buttonColor: provided.buttonColor || DEFAULT_BRANDING.buttonColor,
    companyName: provided.companyName || DEFAULT_BRANDING.companyName,
    companyEmail: provided.companyEmail || DEFAULT_BRANDING.companyEmail,
    companyPhone: provided.companyPhone || DEFAULT_BRANDING.companyPhone,
  };
}

async function fetchBrandingForOrganization(organizationId: string): Promise<EmailBranding> {
  try {
    const { data: org } = await getSupabaseAdmin()
      .from('organizations')
      .select('id, company_name, email, phone')
      .eq('id', organizationId)
      .single();

    if (!org) {
      return DEFAULT_BRANDING;
    }

    const { data: settings } = await getSupabaseAdmin()
      .from('organization_booking_settings')
      .select('branding_logo_url, branding_header_background_color, branding_button_color')
      .eq('organization_id', organizationId)
      .single();

    return {
      logoUrl: settings?.branding_logo_url || DEFAULT_BRANDING.logoUrl,
      headerBackgroundColor: normalizeColor(
        settings?.branding_header_background_color,
        DEFAULT_BRANDING.headerBackgroundColor,
      ),
      buttonColor: normalizeColor(settings?.branding_button_color, DEFAULT_BRANDING.buttonColor),
      companyName: org.company_name || DEFAULT_BRANDING.companyName,
      companyEmail: org.email || DEFAULT_BRANDING.companyEmail,
      companyPhone: org.phone || DEFAULT_BRANDING.companyPhone,
    };
  } catch {
    return DEFAULT_BRANDING;
  }
}

async function resolveBranding(params: {
  provided?: Partial<EmailBranding>;
  organizationId: string;
}): Promise<EmailBranding> {
  if (params.provided && typeof params.provided === 'object') {
    return buildBrandingFromProvided(params.provided);
  }
  return fetchBrandingForOrganization(params.organizationId);
}

// -----------------------------------------------------------
// Helpers
// -----------------------------------------------------------

function formatDutchDate(date: string | null | undefined): string {
  if (!date) {
    return 'Niet opgegeven';
  }
  return new Intl.DateTimeFormat('nl-NL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(date));
}

// null = no name known: the mail writes "Geachte klant" in the recipient's language.
// The Dutch texts the mail always had, and the raw dates behind them for the
// other languages (card #703).
function tripDatesOf(trip: TripRecord | null) {
  return {
    startDate: formatDutchDate(trip?.start_date),
    endDate: formatDutchDate(trip?.end_date),
    startDateValue: trip?.start_date ?? null,
    endDateValue: trip?.end_date ?? null,
  };
}

function buildCustomerName(booker: PilgrimRecord): string | null {
  if (booker.first_name && booker.last_name) {
    return `${booker.first_name} ${booker.last_name}`;
  }
  return booker.first_name || null;
}

function buildPortalLink(token: string): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://app.rihlaah.com';
  return `${siteUrl}/booking/complete-profile?token=${token}`;
}

// -----------------------------------------------------------
// Lines assembly
// -----------------------------------------------------------

function assembleBookingLines(params: {
  booking: Record<string, unknown>;
  pilgrims: PilgrimRecord[];
  tripName: string | null;
  personTypes: PersonTypeConfig[];
}): ConfirmationLine[] {
  const lines = generateBookingLines({
    pilgrims: params.pilgrims,
    roomSelection: params.booking.room_selection as RoomSelectionItem[] | undefined,
    extrasSelection: params.booking.extras_selection as ExtraSelectionItem[] | undefined,
    personTypes: params.personTypes,
  });

  if (lines.length === 0) {
    lines.push({
      description: `${params.tripName || 'Reis'} - Reizigers`,
      quantity: params.pilgrims.length || 1,
      kind: 'travellers',
      reference: params.tripName || undefined,
    });
  }

  const discountAmount = params.booking.discount_amount
    ? Number(params.booking.discount_amount)
    : 0;
  const discountLine = buildDiscountLine({
    discountAmount,
    discountCode: params.booking.discount_code as unknown as { code: string } | null,
  });
  if (discountLine) {
    lines.push(discountLine);
  }

  return lines;
}

function resolvePaymentInfo(booking: Record<string, unknown>) {
  const totalAmount = Number(booking.total_amount) || 0;
  const paymentProvider = (booking.payment_provider as string) || '';
  const isCashPayment = paymentProvider === 'cash' || paymentProvider === 'contant';
  const depositAmount = booking.deposit_amount ? Number(booking.deposit_amount) : null;
  const paymentMethod = (booking.payment_method as string) || 'full';

  return { totalAmount, isCashPayment, depositAmount, paymentMethod };
}

// -----------------------------------------------------------
// Main service function
// -----------------------------------------------------------

async function resolveConfirmationPersonTypes(params: {
  organizationId: string;
  tripId: string;
  personTypesSnapshot: unknown;
}): Promise<PersonTypeConfig[]> {
  return resolveBookingPersonTypes(
    {
      organization_id: params.organizationId,
      trip_id: params.tripId,
      person_types_snapshot: params.personTypesSnapshot,
    },
    (organizationId, tripId) => fetchPersonTypesForTrip(getSupabaseAdmin(), organizationId, tripId),
  );
}

async function prepareConfirmationData(input: BookingConfirmationInput) {
  const booking = await fetchBookingWithTrip({
    bookingId: input.bookingId,
    organizationId: input.organizationId,
  });

  const trip = booking.trip as unknown as TripRecord | null;
  const pilgrims = await fetchBookingPilgrims(input.bookingId);
  const mainBooker = findMainBooker(pilgrims);
  const branding = await resolveBranding({
    provided: input.branding,
    organizationId: input.organizationId,
  });
  const personTypes = await resolveConfirmationPersonTypes({
    organizationId: input.organizationId,
    tripId: trip?.id ?? '',
    personTypesSnapshot: (booking as unknown as Record<string, unknown>).person_types_snapshot,
  });

  return { booking, trip, pilgrims, mainBooker, branding, personTypes };
}

// -----------------------------------------------------------
// Attachment (card #630)
// -----------------------------------------------------------

type ConfirmationEmailParams = Parameters<typeof sendBrandedBookingConfirmation>[0];

async function sendWithAttachment(
  input: BookingConfirmationInput,
  attachmentPending: Promise<AttachmentResolution>,
  email: ConfirmationEmailParams,
) {
  const attachment = await attachmentPending;
  const emailResult = await sendBrandedBookingConfirmation({
    ...email,
    attachments: attachment.status === 'attached' ? [attachment.attachment] : undefined,
  });
  // After the send, so a slow alert never delays the email.
  await reportAttachmentFailure({
    resolution: attachment,
    bookingId: input.bookingId,
    organizationId: input.organizationId,
  });
  return emailResult;
}

export async function sendBookingConfirmation(
  input: BookingConfirmationInput,
): Promise<BookingConfirmationResult> {
  // Started first so the download overlaps the booking queries.
  const attachmentPending = resolveBookingConfirmationAttachment(input.organizationId);
  const { booking, trip, pilgrims, mainBooker, branding, personTypes } =
    await prepareConfirmationData(input);

  const tripName = trip?.trip_name || null;
  const lines = assembleBookingLines({
    booking: booking as unknown as Record<string, unknown>,
    pilgrims,
    tripName,
    personTypes,
  });

  const paymentInfo = resolvePaymentInfo(booking as unknown as Record<string, unknown>);
  const payments = await fetchSuccessfulPayments(input.bookingId);
  const paymentAmounts = calculatePaymentAmounts({
    payments,
    ...paymentInfo,
  });

  const officeDeposit = await resolveOfficeDeposit({
    organizationId: input.organizationId,
    tripId: trip?.id,
    totalAmount: paymentInfo.totalAmount,
    isCashPayment: paymentInfo.isCashPayment,
  });

  const emailResult = await sendWithAttachment(input, attachmentPending, {
    to: mainBooker.email!,
    customerName: buildCustomerName(mainBooker),
    bookingNumber: booking.booking_number,
    tripName,
    ...tripDatesOf(trip),
    lines,
    totalAmount: paymentInfo.totalAmount,
    totalPaid: paymentAmounts.totalPaid,
    outstandingBalance: paymentAmounts.outstandingBalance,
    depositAmount: paymentAmounts.finalDepositAmount,
    outstandingAmount: paymentAmounts.outstandingAmount,
    isCashPayment: paymentInfo.isCashPayment,
    officeDeposit,
    portalLink: buildPortalLink(input.token),
    branding,
    ccOrganization: true,
    organizationId: input.organizationId,
  });

  if (!emailResult.success) {
    throw new InternalEmailError('Failed to send email', emailResult.error);
  }

  return { success: true, email: mainBooker.email! };
}
