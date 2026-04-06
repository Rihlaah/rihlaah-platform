import { sendBrandedInvoiceEmail, sendInvoiceEmail } from '@/lib/email';
import { getOrganizationBranding } from '@/lib/services/branding/branding-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { generateInvoiceLines } from './invoice-line-generator';

import type { InvoiceLine } from '@/emails/InvoiceEmail';

export interface EmailInvoiceResult {
  success: boolean;
  message: string;
  email?: string;
}

interface InvoiceData {
  id: string;
  invoice_number: string;
  total_amount: number;
  type: string;
  invoice_date: string | null;
  created_at: string;
}

interface BookingData {
  id: string;
  booking_number: string;
  organisation_id: string;
  total_amount: number;
  room_selection: unknown;
  extras_selection: unknown;
}

interface MainPilgrim {
  first_name: string | null;
  last_name: string | null;
  email: string;
}

async function fetchInvoiceData(bookingId: string, invoiceId: string): Promise<InvoiceData | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('invoices')
    .select('id, invoice_number, total_amount, type, invoice_date, created_at')
    .eq('id', invoiceId)
    .eq('booking_id', bookingId)
    .single();

  if (error) {
    console.error('[invoice-service] Error fetching invoice:', error);
  }
  return data;
}

async function fetchBookingData(bookingId: string): Promise<BookingData | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('bookings')
    .select('id, booking_number, organisation_id, total_amount, room_selection, extras_selection')
    .eq('id', bookingId)
    .single();

  if (error) {
    console.error('[invoice-service] Error fetching booking:', error);
  }
  return data;
}

async function fetchMainPilgrim(bookingId: string): Promise<MainPilgrim | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('booking_pilgrims')
    .select('first_name, last_name, email')
    .eq('booking_id', bookingId)
    .eq('type', 'main')
    .single();

  if (error) {
    console.error('[invoice-service] Error fetching main pilgrim:', error);
  }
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

async function fetchTripName(bookingId: string): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase
    .from('bookings')
    .select('trip:trips(reisnaam)')
    .eq('id', bookingId)
    .single();
  const trip = data?.trip as unknown as { reisnaam: string } | null;
  return trip?.reisnaam ?? '';
}

interface BuildInvoiceLinesInput {
  invoice: InvoiceData;
  booking: BookingData;
  pilgrims: { person_type_label: string | null; preferred_roomtype: string | null }[];
  tripName: string;
}

function buildInvoiceLines({
  invoice,
  booking,
  pilgrims,
  tripName,
}: BuildInvoiceLinesInput): InvoiceLine[] {
  if (invoice.type === 'credit_note') {
    return [
      {
        description: `Creditering factuur ${booking.booking_number}`,
        quantity: 1,
        unitPrice: Math.abs(invoice.total_amount || 0),
        total: Math.abs(invoice.total_amount || 0),
      },
    ];
  }

  const lines = generateInvoiceLines({
    pilgrims,
    roomSelection:
      (booking.room_selection as Array<{
        room_type_label: string;
        unit_price_per_person: number;
      }>) ?? [],
    extrasSelection: (booking.extras_selection as Array<Record<string, unknown>>) ?? [],
  });

  if (lines.length === 0) {
    return [
      {
        description: tripName || 'Reis',
        quantity: 1,
        unitPrice: Math.abs(invoice.total_amount || booking.total_amount || 0),
        total: Math.abs(invoice.total_amount || booking.total_amount || 0),
      },
    ];
  }

  return lines;
}

function formatInvoiceDate(invoice: InvoiceData): string {
  const dateSource = invoice.invoice_date ?? invoice.created_at;
  return new Date(dateSource).toLocaleDateString('nl-NL');
}

function formatCustomerName(pilgrim: MainPilgrim): string {
  return `${pilgrim.first_name || ''} ${pilgrim.last_name || ''}`.trim() || 'Klant';
}

interface EmailInvoiceInput {
  bookingId: string;
  invoiceId: string;
  pdfBase64: string;
}

export async function emailInvoiceToCustomer({
  bookingId,
  invoiceId,
  pdfBase64,
}: EmailInvoiceInput): Promise<EmailInvoiceResult> {
  try {
    const invoice = await fetchInvoiceData(bookingId, invoiceId);
    if (!invoice) {
      return { success: false, message: 'Factuur niet gevonden.' };
    }

    const booking = await fetchBookingData(bookingId);
    if (!booking) {
      return { success: false, message: 'Boeking niet gevonden.' };
    }

    const mainPilgrim = await fetchMainPilgrim(bookingId);
    if (!mainPilgrim) {
      return { success: false, message: 'Hoofdboeker niet gevonden.' };
    }
    if (!mainPilgrim.email) {
      return { success: false, message: 'Hoofdboeker heeft geen e-mailadres.' };
    }

    const [pilgrims, tripName, { branding }] = await Promise.all([
      fetchAllPilgrims(bookingId),
      fetchTripName(bookingId),
      getOrganizationBranding(booking.organisation_id),
    ]);

    const invoiceLines = buildInvoiceLines({ invoice, booking, pilgrims, tripName });
    const isCreditNote = invoice.type === 'credit_note';

    const emailResult = await sendBrandedInvoiceEmail({
      to: mainPilgrim.email,
      customerName: formatCustomerName(mainPilgrim),
      invoiceNumber: invoice.invoice_number,
      invoiceDate: formatInvoiceDate(invoice),
      bookingNumber: booking.booking_number,
      lines: invoiceLines,
      totalAmount: Math.abs(invoice.total_amount || booking.total_amount || 0),
      isCreditNote,
      pdfBuffer: Buffer.from(pdfBase64, 'base64'),
      branding,
      organisationId: booking.organisation_id,
    });

    if (!emailResult.success) {
      console.error('[invoice-service] Error sending email:', emailResult.error);
      return { success: false, message: 'Fout bij het versturen van de e-mail.' };
    }

    const docType = isCreditNote ? 'Creditnota' : 'Factuur';
    return {
      success: true,
      message: `${docType} verstuurd naar ${mainPilgrim.email}`,
      email: mainPilgrim.email,
    };
  } catch (error: unknown) {
    console.error('[invoice-service] Unexpected error:', error);
    const message =
      error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden.';
    return { success: false, message };
  }
}

export async function emailInvoiceToCustomerLegacy({
  bookingId,
  invoiceId,
  pdfBase64,
}: EmailInvoiceInput): Promise<EmailInvoiceResult> {
  try {
    const supabase = getSupabaseAdmin();

    const { data: invoice } = await supabase
      .from('invoices')
      .select('id, invoice_number, total_amount, type')
      .eq('id', invoiceId)
      .eq('booking_id', bookingId)
      .single();

    if (!invoice) {
      return { success: false, message: 'Factuur niet gevonden.' };
    }

    const booking = await fetchBookingData(bookingId);
    if (!booking) {
      return { success: false, message: 'Boeking niet gevonden.' };
    }

    const mainPilgrim = await fetchMainPilgrim(bookingId);
    if (!mainPilgrim?.email) {
      return { success: false, message: 'Hoofdboeker heeft geen e-mailadres.' };
    }

    const { data: organisation } = await supabase
      .from('organisaties')
      .select('id, bedrijfsnaam, email, telefoon')
      .eq('id', booking.organisation_id)
      .single();

    if (!organisation) {
      return { success: false, message: 'Organisatie niet gevonden.' };
    }

    const totalAmount = new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
    }).format(Math.abs(invoice.total_amount || 0));

    const emailResult = await sendInvoiceEmail({
      to: mainPilgrim.email,
      customerName: formatCustomerName(mainPilgrim),
      invoiceNumber: invoice.invoice_number,
      bookingNumber: booking.booking_number,
      totalAmount,
      pdfBuffer: Buffer.from(pdfBase64, 'base64'),
      organisation: {
        name: organisation.bedrijfsnaam,
        email: organisation.email,
        phone: organisation.telefoon,
      },
    });

    if (!emailResult.success) {
      return { success: false, message: 'Fout bij het versturen van de e-mail.' };
    }

    return {
      success: true,
      message: `Factuur verstuurd naar ${mainPilgrim.email}`,
      email: mainPilgrim.email,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Er is een onverwachte fout opgetreden.';
    return { success: false, message };
  }
}
