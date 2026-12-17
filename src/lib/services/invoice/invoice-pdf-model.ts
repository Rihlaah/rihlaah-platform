import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { type InvoicePdfLogo, loadInvoiceLogo } from './invoice-pdf-logo';
import { type BookingData, buildInvoiceLines, type InvoiceData } from './invoice-service';
import { describeCreditedInvoice } from './invoice-snapshot-lines';

import type { InvoiceLine } from '@/emails/InvoiceEmail';

export interface InvoicePdfParty {
  name: string;
  addressLines: string[];
  email: string | null;
}

export interface InvoicePdfOrganization extends InvoicePdfParty {
  phone: string | null;
  cocNumber: string | null;
  vatNumber: string | null;
  iban: string | null;
}

/** The app's invoice page colours its title, table rule and du'a with this. */
export const INVOICE_DEFAULT_COLOR = '#b38944';

export interface InvoicePdfBranding {
  color: string;
  logo: InvoicePdfLogo | null;
}

export interface InvoicePdfModel {
  isCreditNote: boolean;
  invoiceNumber: string;
  invoiceDate: string;
  bookingNumber: string;
  tripName: string | null;
  organization: InvoicePdfOrganization;
  customer: InvoicePdfParty;
  lines: InvoiceLine[];
  total: number;
  branding: InvoicePdfBranding;
}

type InvoiceRow = InvoiceData & { booking_id: string; correction_amount?: number | null };

export class InvoicePdfDataError extends Error {}

interface InvoiceBookingRow extends BookingData {
  trip: { trip_name: string | null } | null;
}

async function fetchInvoice(invoiceId: string): Promise<InvoiceRow> {
  const { data } = await getSupabaseAdmin()
    .from('invoices')
    .select(
      'id, booking_id, invoice_number, total_amount, correction_amount, type, invoice_date, created_at, snapshot, credits_invoice_id',
    )
    .eq('id', invoiceId)
    .maybeSingle();
  if (!data) {
    throw new InvoicePdfDataError('Factuur niet gevonden');
  }
  return data as InvoiceRow;
}

async function fetchBooking(bookingId: string): Promise<InvoiceBookingRow> {
  const { data } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      `id, booking_number, organization_id, trip_id, total_amount, room_selection,
       extras_selection, person_types_snapshot, trip:trips(trip_name)`,
    )
    .eq('id', bookingId)
    .maybeSingle();
  if (!data) {
    throw new InvoicePdfDataError('Boeking niet gevonden');
  }
  return data as unknown as InvoiceBookingRow;
}

interface PilgrimRow {
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  type?: string;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  person_type_label?: string | null;
  preferred_roomtype?: string | null;
}

async function fetchPilgrims(bookingId: string): Promise<PilgrimRow[]> {
  const { data } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select(
      'first_name, last_name, email, type, address, postal_code, city, person_type_label, preferred_roomtype',
    )
    .eq('booking_id', bookingId);
  return (data ?? []) as PilgrimRow[];
}

async function fetchOrganization(organizationId: string): Promise<InvoicePdfOrganization> {
  const { data } = await getSupabaseAdmin()
    .from('organizations')
    .select('company_name, address, postal_code, city, phone, email, coc_number, vat_number, iban')
    .eq('id', organizationId)
    .maybeSingle();
  if (!data) {
    throw new InvoicePdfDataError('Organisatie niet gevonden');
  }
  return {
    name: data.company_name ?? '',
    addressLines: joinAddress(data.address, data.postal_code, data.city),
    email: data.email ?? null,
    phone: data.phone ?? null,
    cocNumber: data.coc_number ?? null,
    vatNumber: data.vat_number ?? null,
    iban: data.iban ?? null,
  };
}

function joinAddress(
  street: string | null | undefined,
  postalCode: string | null | undefined,
  city: string | null | undefined,
): string[] {
  const cityLine = [postalCode, city].filter(Boolean).join(' ');
  return [street, cityLine].filter((line): line is string => Boolean(line));
}

async function fetchBranding(organizationId: string): Promise<InvoicePdfBranding> {
  const { data } = await getSupabaseAdmin()
    .from('organization_booking_settings')
    .select('branding_logo_url, branding_button_color')
    .eq('organization_id', organizationId)
    .maybeSingle();
  const color = data?.branding_button_color as string | null | undefined;
  return {
    color: color && /^#[0-9a-f]{6}$/i.test(color) ? color : INVOICE_DEFAULT_COLOR,
    logo: await loadInvoiceLogo((data?.branding_logo_url as string | null | undefined) ?? null),
  };
}

async function fetchCreditedNumber(creditsInvoiceId: string | null): Promise<string | null> {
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

function buildCustomer(invoice: InvoiceData, pilgrims: PilgrimRow[]): InvoicePdfParty {
  const live = pilgrims.find((pilgrim) => pilgrim.type === 'main');
  const source: Partial<PilgrimRow> = invoice.snapshot?.main_booker ?? live ?? {};
  const name = [source.first_name, source.last_name].filter(Boolean).join(' ');
  return {
    name: name || 'Klant',
    addressLines: joinAddress(source.address, source.postal_code, source.city),
    email: source.email ?? null,
  };
}

function formatDate(invoice: InvoiceData): string {
  return new Date(invoice.invoice_date ?? invoice.created_at).toLocaleDateString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Europe/Amsterdam',
  });
}

/** Credit-note amounts as the app shows them: the credited invoice, minus kept costs. */
function creditNoteAmounts(invoice: InvoiceRow): { credited: number; kept: number } {
  return {
    credited: Math.abs(Number(invoice.total_amount) || 0),
    kept: Math.abs(Number(invoice.correction_amount) || 0),
  };
}

async function buildCreditNoteLines(
  invoice: InvoiceRow,
  bookingNumber: string,
): Promise<InvoiceLine[]> {
  const creditedNumber = await fetchCreditedNumber(invoice.credits_invoice_id);
  const { credited, kept } = creditNoteAmounts(invoice);
  const description = describeCreditedInvoice(creditedNumber, bookingNumber);
  const lines = [{ description, quantity: 1, unitPrice: -credited, total: -credited }];
  if (kept > 0) {
    lines.push({
      description: 'Ingehouden annuleringskosten',
      quantity: 1,
      unitPrice: kept,
      total: kept,
    });
  }
  return lines;
}

function modelTotal(invoice: InvoiceRow): number {
  if (invoice.type !== 'credit_note') {
    return Number(invoice.total_amount) || 0;
  }
  const { credited, kept } = creditNoteAmounts(invoice);
  return -Math.abs(credited - kept);
}

async function buildLines(params: {
  invoice: InvoiceRow;
  booking: InvoiceBookingRow;
  pilgrims: PilgrimRow[];
}): Promise<InvoiceLine[]> {
  const { invoice, booking, pilgrims } = params;
  if (invoice.type === 'credit_note') {
    return buildCreditNoteLines(invoice, booking.booking_number);
  }
  return buildInvoiceLines({
    invoice,
    booking,
    pilgrims: pilgrims.map((pilgrim) => ({
      person_type_label: pilgrim.person_type_label ?? null,
      preferred_roomtype: pilgrim.preferred_roomtype ?? null,
    })),
    tripName: booking.trip?.trip_name ?? '',
  });
}

/**
 * Everything the invoice PDF shows, read from the frozen invoice (snapshot)
 * with the legacy fallback of the invoice mail. Credit notes show negative
 * amounts. Throws InvoicePdfDataError when a row is missing.
 */
export async function loadInvoicePdfModel(invoiceId: string): Promise<InvoicePdfModel> {
  const invoice = await fetchInvoice(invoiceId);
  const booking = await fetchBooking(invoice.booking_id);
  const [organization, pilgrims, branding] = await Promise.all([
    fetchOrganization(booking.organization_id),
    fetchPilgrims(booking.id),
    fetchBranding(booking.organization_id),
  ]);
  const lines = await buildLines({ invoice, booking, pilgrims });
  return {
    isCreditNote: invoice.type === 'credit_note',
    invoiceNumber: invoice.invoice_number,
    invoiceDate: formatDate(invoice),
    bookingNumber: invoice.snapshot?.booking_number ?? booking.booking_number,
    tripName: invoice.snapshot?.trip_name ?? booking.trip?.trip_name ?? null,
    organization,
    customer: buildCustomer(invoice, pilgrims),
    lines,
    total: modelTotal(invoice),
    branding,
  };
}
