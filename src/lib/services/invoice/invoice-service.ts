import { sendBrandedInvoiceEmail, sendInvoiceEmail } from '@/lib/email';
import { dutchText } from '@/lib/i18n/dutch-text';
import { sendAlert } from '@/lib/monitoring/alert';
import { fetchPersonTypesForTrip } from '@/lib/repositories/person-type-settings-repository';
import { resolveBookingPersonTypes } from '@/lib/services/booking/booking-line-builder';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { DEFAULT_ORGANIZATION_TIME_ZONE } from '@/lib/utils/date-time';

import { generateInvoiceLines } from './invoice-line-generator';
import {
  buildInvoiceLinesFromSnapshot,
  describeCreditedInvoice,
  isInvoiceSnapshot,
} from './invoice-snapshot-lines';

import type { InvoiceSnapshot } from './invoice-snapshot-lines';
import type { InvoiceLine } from '@/emails/InvoiceEmail';
import type { Translate } from '@/lib/i18n/translate';

export interface EmailInvoiceResult {
  success: boolean;
  message: string;
  email?: string;
}

export interface InvoiceData {
  id: string;
  invoice_number: string;
  total_amount: number;
  type: string;
  invoice_date: string | null;
  created_at: string;
  snapshot: InvoiceSnapshot | null;
  credits_invoice_id: string | null;
}

export interface BookingData {
  id: string;
  booking_number: string;
  organization_id: string;
  trip_id: string;
  total_amount: number;
  room_selection: unknown;
  extras_selection: unknown;
  person_types_snapshot: unknown | null;
}

interface MainPilgrim {
  first_name: string | null;
  last_name: string | null;
  email: string;
}

async function fetchInvoiceData(bookingId: string, invoiceId: string): Promise<InvoiceData | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('invoices')
    .select(
      'id, invoice_number, total_amount, type, invoice_date, created_at, snapshot, credits_invoice_id',
    )
    .eq('id', invoiceId)
    .eq('booking_id', bookingId)
    .single();

  return data;
}

async function fetchBookingData(bookingId: string): Promise<BookingData | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('bookings')
    .select(
      'id, booking_number, organization_id, trip_id, total_amount, room_selection, extras_selection, person_types_snapshot',
    )
    .eq('id', bookingId)
    .single();

  return data;
}

async function fetchMainPilgrim(bookingId: string): Promise<MainPilgrim | null> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('booking_pilgrims')
    .select('first_name, last_name, email')
    .eq('booking_id', bookingId)
    .eq('type', 'main')
    .single();

  return data;
}

async function fetchAllPilgrims(bookingId: string) {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('booking_pilgrims')
    .select('person_type_label, preferred_roomtype')
    .eq('booking_id', bookingId);
  return data ?? [];
}

async function fetchCreditedInvoiceNumber(creditsInvoiceId: string | null) {
  if (!creditsInvoiceId) {
    return null;
  }
  const { data } = await getSupabaseAdmin()
    .from('invoices')
    .select('invoice_number')
    .eq('id', creditsInvoiceId)
    .maybeSingle();
  return (data?.invoice_number as string | undefined) ?? null;
}

async function fetchTripName(bookingId: string): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('bookings')
    .select('trip:trips(trip_name)')
    .eq('id', bookingId)
    .single();
  const trip = data?.trip as unknown as { trip_name: string } | null;
  return trip?.trip_name ?? '';
}

export interface BuildInvoiceLinesInput {
  invoice: InvoiceData;
  booking: BookingData;
  pilgrims: { person_type_label: string | null; preferred_roomtype: string | null }[];
  tripName: string;
}

function buildCreditNoteLine(description: string, amount: number): InvoiceLine[] {
  const absoluteAmount = Math.abs(amount);
  return [
    {
      description,
      quantity: 1,
      unitPrice: absoluteAmount,
      total: absoluteAmount,
    },
  ];
}

function buildFallbackInvoiceLine(tripName: string, amount: number): InvoiceLine[] {
  const absoluteAmount = Math.abs(amount);
  return [
    {
      description: tripName || 'Reis',
      quantity: 1,
      unitPrice: absoluteAmount,
      total: absoluteAmount,
    },
  ];
}

async function resolveInvoicePersonTypes(booking: BookingData) {
  return resolveBookingPersonTypes(
    {
      organization_id: booking.organization_id,
      trip_id: booking.trip_id,
      person_types_snapshot: booking.person_types_snapshot,
    },
    (organizationId, tripId) => fetchPersonTypesForTrip(getSupabaseAdmin(), organizationId, tripId),
  );
}

async function buildCreditNoteLines(invoice: InvoiceData, booking: BookingData) {
  const creditedNumber = await fetchCreditedInvoiceNumber(invoice.credits_invoice_id);
  const description = describeCreditedInvoice(creditedNumber, booking.booking_number);
  return buildCreditNoteLine(description, invoice.total_amount || 0);
}

async function buildSnapshotLines(
  invoice: InvoiceData,
  snapshot: InvoiceSnapshot,
  booking: BookingData,
): Promise<InvoiceLine[]> {
  const personTypes = await resolveInvoicePersonTypes({
    ...booking,
    person_types_snapshot: snapshot.person_types_snapshot ?? null,
  });
  return buildInvoiceLinesFromSnapshot({
    snapshot,
    personTypes,
    invoiceTotal: invoice.total_amount || 0,
  });
}

export async function buildInvoiceLines({
  invoice,
  booking,
  pilgrims,
  tripName,
}: BuildInvoiceLinesInput): Promise<InvoiceLine[]> {
  if (invoice.type === 'credit_note') {
    return buildCreditNoteLines(invoice, booking);
  }

  if (isInvoiceSnapshot(invoice.snapshot)) {
    return buildSnapshotLines(invoice, invoice.snapshot, booking);
  }

  const personTypes = await resolveInvoicePersonTypes(booking);
  const lines = generateInvoiceLines({
    pilgrims,
    roomSelection:
      (booking.room_selection as Array<{
        room_type_label: string;
        unit_price_per_person: number;
      }>) ?? [],
    extrasSelection: (booking.extras_selection as Array<Record<string, unknown>>) ?? [],
    personTypes,
  });

  if (lines.length === 0) {
    return buildFallbackInvoiceLine(tripName, invoice.total_amount || booking.total_amount || 0);
  }

  return lines;
}

// The same calendar day as YYYY-MM-DD, for the languages other than Dutch (card #703).
function invoiceDayValue(invoice: InvoiceData): string {
  const dateSource = invoice.invoice_date ?? invoice.created_at;
  return new Date(dateSource).toLocaleDateString('en-CA', {
    timeZone: DEFAULT_ORGANIZATION_TIME_ZONE,
  });
}

function formatInvoiceDate(invoice: InvoiceData): string {
  const dateSource = invoice.invoice_date ?? invoice.created_at;
  // The invoice date is the Dutch calendar day, whatever zone the server runs in.
  return new Date(dateSource).toLocaleDateString('nl-NL', {
    timeZone: DEFAULT_ORGANIZATION_TIME_ZONE,
  });
}

// An empty name: the mail writes "Klant" in the language of the recipient.
function formatCustomerName(pilgrim: MainPilgrim, snapshot?: InvoiceSnapshot | null): string {
  const source =
    isInvoiceSnapshot(snapshot) && snapshot.main_booker ? snapshot.main_booker : pilgrim;
  return `${source.first_name || ''} ${source.last_name || ''}`.trim();
}

function sentMessage(invoice: InvoiceData, email: string, translate: Translate): string {
  const sentKey = invoice.type === 'credit_note' ? 'sentCreditNote' : 'sentInvoice';
  return translate(sentKey, { email });
}

interface EmailInvoiceInput {
  bookingId: string;
  invoiceId: string;
  /**
   * Card #650: the server-rendered PDF of the invoice (renderInvoicePdf), the
   * same file the organizer downloads. Called only after the invoice is
   * found on the booking.
   */
  renderPdf: (invoiceId: string) => Promise<Buffer>;
  /** Reads `bookings.invoice`; the messages shown to the organiser. Dutch when omitted. */
  translate?: Translate;
}

interface LegacyEmailInvoiceInput {
  bookingId: string;
  invoiceId: string;
  pdfBase64: string;
  translate?: Translate;
}

const dutchInvoiceText = dutchText('bookings.invoice');

interface ValidatedInvoiceData {
  invoice: InvoiceData;
  booking: BookingData;
  mainPilgrim: MainPilgrim;
}

async function fetchValidatedInvoiceData(
  bookingId: string,
  invoiceId: string,
  translate: Translate,
): Promise<ValidatedInvoiceData | EmailInvoiceResult> {
  const invoice = await fetchInvoiceData(bookingId, invoiceId);
  if (!invoice) {
    return { success: false, message: translate('invoiceNotFound') };
  }

  const booking = await fetchBookingData(bookingId);
  if (!booking) {
    return { success: false, message: translate('bookingNotFound') };
  }

  const mainPilgrim = await fetchMainPilgrim(bookingId);
  if (!mainPilgrim?.email) {
    return { success: false, message: translate('mainBookerNoEmail') };
  }

  return { invoice, booking, mainPilgrim };
}

function isValidationError(
  result: ValidatedInvoiceData | EmailInvoiceResult,
): result is EmailInvoiceResult {
  return 'success' in result;
}

function formatEmailError(error: unknown, translate: Translate): EmailInvoiceResult {
  const message = error instanceof Error ? error.message : translate('unexpected');
  return { success: false, message };
}

export async function emailInvoiceToCustomer({
  bookingId,
  invoiceId,
  renderPdf,
  translate = dutchInvoiceText,
}: EmailInvoiceInput): Promise<EmailInvoiceResult> {
  try {
    const result = await fetchValidatedInvoiceData(bookingId, invoiceId, translate);
    if (isValidationError(result)) {
      return result;
    }

    const { invoice, booking, mainPilgrim } = result;

    const [pilgrims, tripName, { branding }] = await Promise.all([
      invoice.snapshot ? Promise.resolve([]) : fetchAllPilgrims(bookingId),
      fetchTripName(bookingId),
      getOrganizationBranding(booking.organization_id),
    ]);

    const invoiceLines = await buildInvoiceLines({ invoice, booking, pilgrims, tripName });

    const emailResult = await sendBrandedInvoiceEmail({
      to: mainPilgrim.email,
      customerName: formatCustomerName(mainPilgrim, invoice.snapshot),
      invoiceNumber: invoice.invoice_number,
      invoiceDate: formatInvoiceDate(invoice),
      invoiceDateValue: invoiceDayValue(invoice),
      bookingNumber: invoice.snapshot?.booking_number ?? booking.booking_number,
      lines: invoiceLines,
      totalAmount: Math.abs(invoice.total_amount || booking.total_amount || 0),
      isCreditNote: invoice.type === 'credit_note',
      pdfBuffer: await renderPdf(invoice.id),
      branding,
      organizationId: booking.organization_id,
    });

    if (!emailResult.success) {
      return { success: false, message: translate('mailFailed') };
    }

    return {
      success: true,
      message: sentMessage(invoice, mainPilgrim.email, translate),
      email: mainPilgrim.email,
    };
  } catch (error: unknown) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.email-invoice-to-customer.unhandled',
      title: 'Unhandled error emailing an invoice to a customer',
      bookingId,
    });
    return formatEmailError(error, translate);
  }
}

async function fetchLegacyOrganization(organizationId: string) {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('organizations')
    .select('id, company_name, email, phone')
    .eq('id', organizationId)
    .single();
  return data;
}

function formatCurrencyEur(amount: number): string {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount);
}

export async function emailInvoiceToCustomerLegacy({
  bookingId,
  invoiceId,
  pdfBase64,
  translate = dutchInvoiceText,
}: LegacyEmailInvoiceInput): Promise<EmailInvoiceResult> {
  try {
    const result = await fetchValidatedInvoiceData(bookingId, invoiceId, translate);
    if (isValidationError(result)) {
      return result;
    }

    const { invoice, booking, mainPilgrim } = result;

    const organization = await fetchLegacyOrganization(booking.organization_id);
    if (!organization) {
      return { success: false, message: translate('organizationNotFound') };
    }

    const emailResult = await sendInvoiceEmail({
      to: mainPilgrim.email,
      customerName: formatCustomerName(mainPilgrim),
      invoiceNumber: invoice.invoice_number,
      bookingNumber: booking.booking_number,
      totalAmount: formatCurrencyEur(Math.abs(invoice.total_amount || 0)),
      totalAmountValue: Math.abs(invoice.total_amount || 0),
      organizationId: booking.organization_id,
      pdfBuffer: Buffer.from(pdfBase64, 'base64'),
      organization: {
        name: organization.company_name,
        email: organization.email,
        phone: organization.phone,
      },
    });

    if (!emailResult.success) {
      return { success: false, message: translate('mailFailed') };
    }

    return {
      success: true,
      message: translate('sentInvoice', { email: mainPilgrim.email }),
      email: mainPilgrim.email,
    };
  } catch (error: unknown) {
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.email-invoice-to-customer-legacy.unhandled',
      title: 'Unhandled error emailing a legacy invoice to a customer',
      bookingId,
    });
    return formatEmailError(error, translate);
  }
}
