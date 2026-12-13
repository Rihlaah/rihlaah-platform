import { fetchPersonTypesForTrip } from '@/lib/repositories/person-type-settings-repository';
import { resolveBookingPersonTypes } from '@/lib/services/booking/booking-line-builder';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { DEFAULT_ORGANIZATION_TIME_ZONE } from '@/lib/utils/date-time';

import { authenticateOrganizer } from './organizer-auth';
import {
  OrganizerDatabaseError,
  OrganizerNotFoundError,
  OrganizerValidationError,
} from './organizer-service-errors';

import type { PersonTypeConfig } from '@/lib/types/person-type';

// -----------------------------------------------------------
// Types
// -----------------------------------------------------------

interface InvoiceGetInput {
  bookingId: string;
  authHeader: string | null;
  organizationId?: string | null;
  invoiceId?: string | null;
}

interface InvoicePatchInput {
  bookingId: string;
  authHeader: string | null;
  organizationId?: string | null;
  invoiceNumber: string;
}

interface PilgrimRecord {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  type: string;
  preferred_roomtype: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  person_type_label?: string | null;
}

interface InvoiceDataResult {
  invoice: Record<string, unknown>;
  booking: Record<string, unknown>;
  customer: Record<string, unknown> | null;
  organization: Record<string, unknown>;
  branding: Record<string, unknown>;
  amounts: Record<string, unknown>;
  trip: Record<string, unknown> | null;
  discount_code_name: string | null;
  invoice_date: string;
  original_invoice_number: string | null;
  person_types: PersonTypeConfig[];
}

// -----------------------------------------------------------
// Booking verification
// -----------------------------------------------------------

async function verifyBookingAccess(params: { bookingId: string; organizationId: string }) {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select(
      `
      id, booking_number, organization_id, trip_id,
      total_amount, room_selection, extras_selection,
      discount_amount, discount_code_id, created_at,
      person_types_snapshot, persons_amount, persons_discount_amount
    `,
    )
    .eq('id', params.bookingId)
    .eq('organization_id', params.organizationId)
    .single();

  if (error || !data) {
    throw new OrganizerNotFoundError('Booking not found or access denied');
  }
  return data;
}

// -----------------------------------------------------------
// Invoice fetching
// -----------------------------------------------------------

async function fetchSpecificInvoice(params: { invoiceId: string; bookingId: string }) {
  const { data, error } = await getSupabaseAdmin()
    .from('invoices')
    .select('*')
    .eq('id', params.invoiceId)
    .eq('booking_id', params.bookingId)
    .maybeSingle();

  if (error) {
    throw new OrganizerDatabaseError(`Invoice query failed: ${error.message}`);
  }
  if (!data) {
    throw new OrganizerNotFoundError('Invoice not found');
  }
  return data;
}

async function fetchDefaultInvoice(bookingId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from('invoices')
    .select('*')
    .eq('booking_id', bookingId)
    .eq('type', 'invoice')
    .maybeSingle();

  if (error) {
    throw new OrganizerDatabaseError(`Invoice query failed: ${error.message}`);
  }
  if (!data) {
    throw new OrganizerNotFoundError(
      'Factuur is nog niet gegenereerd. Wacht tot de boeking bevestigd is.',
    );
  }
  return data;
}

// -----------------------------------------------------------
// Pilgrims fetching
// -----------------------------------------------------------

async function fetchBookingPilgrims(bookingId: string): Promise<PilgrimRecord[]> {
  const { data } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select(
      'id, first_name, last_name, email, phone, type, preferred_roomtype, address, postal_code, city',
    )
    .eq('booking_id', bookingId);

  if (!data || data.length === 0) {
    return [];
  }
  return enrichWithPersonTypeLabel(data as PilgrimRecord[], bookingId);
}

async function enrichWithPersonTypeLabel(
  pilgrims: PilgrimRecord[],
  bookingId: string,
): Promise<PilgrimRecord[]> {
  try {
    const { data } = await getSupabaseAdmin()
      .from('booking_pilgrims')
      .select('id, person_type_label')
      .eq('booking_id', bookingId)
      .in(
        'id',
        pilgrims.map((pilgrim) => pilgrim.id),
      );

    if (!data) {
      return pilgrims;
    }

    const labelMap = new Map(data.map((row) => [row.id, row.person_type_label]));
    return pilgrims.map((pilgrim) => ({
      ...pilgrim,
      person_type_label: (labelMap.get(pilgrim.id) as string | null) || null,
    }));
  } catch {
    return pilgrims;
  }
}

// -----------------------------------------------------------
// Organization data
// -----------------------------------------------------------

async function fetchOrganization(organizationId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from('organizations')
    .select(
      'id, company_name, address, postal_code, city, phone, email, coc_number, vat_number, iban',
    )
    .eq('id', organizationId)
    .maybeSingle();

  if (error || !data) {
    throw new OrganizerNotFoundError('Organization not found');
  }
  return data;
}

async function fetchOrgBrandingSettings(organizationId: string) {
  const { data } = await getSupabaseAdmin()
    .from('organization_booking_settings')
    .select('branding_logo_url, branding_button_color')
    .eq('organization_id', organizationId)
    .maybeSingle();

  return data;
}

// -----------------------------------------------------------
// Trip data
// -----------------------------------------------------------

async function fetchTrip(tripId: string | null) {
  if (!tripId) {
    return null;
  }

  const { data } = await getSupabaseAdmin()
    .from('trips')
    .select('id, trip_name')
    .eq('id', tripId)
    .maybeSingle();

  return data;
}

// -----------------------------------------------------------
// Discount code
// -----------------------------------------------------------

async function fetchDiscountCodeName(discountCodeId: string | null): Promise<string | null> {
  if (!discountCodeId) {
    return null;
  }

  const { data } = await getSupabaseAdmin()
    .from('discount_codes')
    .select('code')
    .eq('id', discountCodeId)
    .maybeSingle();

  return data?.code ?? null;
}

// -----------------------------------------------------------
// Credit note data
// -----------------------------------------------------------

async function fetchCreditNoteData(bookingId: string) {
  const { data: refundPayments } = await getSupabaseAdmin()
    .from('booking_payments')
    .select('amount')
    .eq('booking_id', bookingId)
    .eq('payment_type', 'refund')
    .lt('amount', 0);

  const refundTotal = (refundPayments ?? []).reduce(
    (sum, payment) => sum + Math.abs(Number(payment.amount)),
    0,
  );

  const { data: originalInvoice } = await getSupabaseAdmin()
    .from('invoices')
    .select('invoice_number')
    .eq('booking_id', bookingId)
    .eq('type', 'invoice')
    .maybeSingle();

  return {
    refundTotal,
    originalInvoiceNumber: originalInvoice?.invoice_number ?? null,
  };
}

// -----------------------------------------------------------
// Invoice amounts
// -----------------------------------------------------------

interface InvoiceAmounts {
  displayTotal: number;
  invoiceTotalAmount: number | null;
  invoiceCorrectionAmount: number;
}

function calculateInvoiceAmounts(params: {
  invoice: Record<string, unknown>;
  bookingTotalAmount: number;
}): InvoiceAmounts {
  const invoiceTotalAmount =
    params.invoice.total_amount != null ? Number(params.invoice.total_amount) : null;
  const invoiceCorrectionAmount =
    params.invoice.correction_amount != null ? Number(params.invoice.correction_amount) : 0;

  let displayTotal: number;
  if (params.invoice.type === 'credit_note') {
    displayTotal = (invoiceTotalAmount || 0) + invoiceCorrectionAmount;
  } else {
    displayTotal = invoiceTotalAmount !== null ? invoiceTotalAmount : params.bookingTotalAmount;
  }

  return { displayTotal, invoiceTotalAmount, invoiceCorrectionAmount };
}

// -----------------------------------------------------------
// Date formatting
// -----------------------------------------------------------

function formatInvoiceDate(invoice: Record<string, unknown>): string {
  const dateValue = (invoice.invoice_date || invoice.created_at) as string | null;
  const date = dateValue ? new Date(dateValue) : new Date();
  // The invoice date is the Dutch calendar day, whatever zone the server runs in.
  return date.toLocaleDateString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: DEFAULT_ORGANIZATION_TIME_ZONE,
  });
}

// -----------------------------------------------------------
// Response builders
// -----------------------------------------------------------

function buildCustomerResponse(mainPilgrim: PilgrimRecord | undefined) {
  if (!mainPilgrim) {
    return null;
  }
  return {
    first_name: mainPilgrim.first_name,
    last_name: mainPilgrim.last_name,
    email: mainPilgrim.email,
    phone: mainPilgrim.phone,
    address: mainPilgrim.address || null,
    postal_code: mainPilgrim.postal_code || null,
    city: mainPilgrim.city || null,
  };
}

function buildOrganizationResponse(org: Record<string, unknown>) {
  return {
    id: org.id,
    company_name: org.company_name,
    address: org.address,
    postal_code: org.postal_code,
    city: org.city,
    phone: org.phone,
    email: org.email,
    coc_number: org.coc_number,
    vat_number: org.vat_number,
    bankrekening: (org.iban as string) || null,
  };
}

// -----------------------------------------------------------
// Invoice response building
// -----------------------------------------------------------

function buildInvoiceResponse(params: {
  invoice: Record<string, unknown>;
  amounts: InvoiceAmounts;
}): Record<string, unknown> {
  const inv = params.invoice;
  return {
    id: inv.id,
    invoice_number: inv.invoice_number,
    type: inv.type || 'invoice',
    total_amount: params.amounts.invoiceTotalAmount,
    correction_amount: params.amounts.invoiceCorrectionAmount,
    invoice_date: inv.invoice_date || inv.created_at,
    created_at: inv.created_at,
    updated_at: inv.updated_at,
  };
}

function buildBookingResponse(params: {
  booking: Record<string, unknown>;
  pilgrims: PilgrimRecord[];
}): Record<string, unknown> {
  const bk = params.booking;
  return {
    id: bk.id,
    booking_number: bk.booking_number,
    total_amount: bk.total_amount,
    persons_amount: bk.persons_amount ?? 0,
    persons_discount_amount: bk.persons_discount_amount ?? 0,
    // extras_selection is nullable in the DB (no extras purchased -> NULL);
    // room_selection is NOT NULL there, but both are guarded the same way
    // the customer-facing invoice-service already does, so the invoice page
    // never has to `.map()` over a null field.
    room_selection: bk.room_selection ?? [],
    extras_selection: bk.extras_selection ?? [],
    discount_amount: bk.discount_amount || null,
    discount_code_id: bk.discount_code_id || null,
    created_at: bk.created_at,
    booking_pilgrims: params.pilgrims,
  };
}

// Card #240 P3: person_types_snapshot present (booking created after this
// card) resolves directly; a legacy booking (snapshot NULL) fetches the
// trip's current resolved config — see resolveBookingPersonTypes.
async function resolveInvoicePersonTypes(
  booking: Record<string, unknown>,
): Promise<PersonTypeConfig[]> {
  return resolveBookingPersonTypes(
    {
      organization_id: booking.organization_id as string,
      trip_id: (booking.trip_id as string | null) ?? '',
      person_types_snapshot: booking.person_types_snapshot,
    },
    (organizationId, tripId) => fetchPersonTypesForTrip(getSupabaseAdmin(), organizationId, tripId),
  );
}

async function fetchRelatedData(params: {
  bookingId: string;
  booking: Record<string, unknown>;
  organizationId: string;
}) {
  const resolvedOrgId = (params.booking.organization_id as string) || params.organizationId;
  const [pilgrims, organization, orgSettings, trip, discountCodeName] = await Promise.all([
    fetchBookingPilgrims(params.bookingId),
    fetchOrganization(resolvedOrgId),
    fetchOrgBrandingSettings(resolvedOrgId),
    fetchTrip(params.booking.trip_id as string | null),
    fetchDiscountCodeName(params.booking.discount_code_id as string | null),
  ]);

  return { pilgrims, organization, orgSettings, trip, discountCodeName, resolvedOrgId };
}

async function resolveCreditNoteNumber(params: {
  invoice: Record<string, unknown>;
  bookingId: string;
}): Promise<string | null> {
  if (params.invoice.type !== 'credit_note') {
    return null;
  }
  const creditData = await fetchCreditNoteData(params.bookingId);
  return creditData.originalInvoiceNumber;
}

// -----------------------------------------------------------
// Main service functions
// -----------------------------------------------------------

export async function getInvoiceData(input: InvoiceGetInput): Promise<InvoiceDataResult> {
  if (!input.bookingId) {
    throw new OrganizerValidationError('Booking ID is required');
  }

  const { organizationId } = await authenticateOrganizer(input.authHeader, input.organizationId);
  const booking = await verifyBookingAccess({ bookingId: input.bookingId, organizationId });

  const invoice = input.invoiceId
    ? await fetchSpecificInvoice({ invoiceId: input.invoiceId, bookingId: input.bookingId })
    : await fetchDefaultInvoice(input.bookingId);

  const invoiceRecord = invoice as Record<string, unknown>;
  const bookingRecord = booking as unknown as Record<string, unknown>;

  const related = await fetchRelatedData({
    bookingId: input.bookingId,
    booking: bookingRecord,
    organizationId,
  });
  const personTypes = await resolveInvoicePersonTypes(bookingRecord);

  const amounts = calculateInvoiceAmounts({
    invoice: invoiceRecord,
    bookingTotalAmount: Number(booking.total_amount) || 0,
  });

  const originalInvoiceNumber = await resolveCreditNoteNumber({
    invoice: invoiceRecord,
    bookingId: input.bookingId,
  });

  const mainPilgrim = related.pilgrims.find((pilgrim) => pilgrim.type === 'main');

  return {
    invoice: buildInvoiceResponse({ invoice: invoiceRecord, amounts }),
    booking: buildBookingResponse({ booking: bookingRecord, pilgrims: related.pilgrims }),
    customer: buildCustomerResponse(mainPilgrim),
    organization: buildOrganizationResponse(
      related.organization as unknown as Record<string, unknown>,
    ),
    branding: {
      logo_url: related.orgSettings?.branding_logo_url || null,
      button_color: related.orgSettings?.branding_button_color || null,
    },
    amounts: { total: amounts.displayTotal },
    trip: related.trip ? { id: related.trip.id, trip_name: related.trip.trip_name } : null,
    discount_code_name: related.discountCodeName,
    invoice_date: formatInvoiceDate(invoiceRecord),
    original_invoice_number: originalInvoiceNumber,
    person_types: personTypes,
  };
}

export async function updateInvoiceNumber(
  input: InvoicePatchInput,
): Promise<Record<string, unknown>> {
  if (!input.invoiceNumber || typeof input.invoiceNumber !== 'string') {
    throw new OrganizerValidationError('invoice_number is required and must be a string');
  }

  const { organizationId } = await authenticateOrganizer(input.authHeader, input.organizationId);

  await verifyBookingAccess({
    bookingId: input.bookingId,
    organizationId,
  });

  const { data, error } = await getSupabaseAdmin()
    .from('invoices')
    .update({ invoice_number: input.invoiceNumber })
    .eq('booking_id', input.bookingId)
    .select()
    .single();

  if (error) {
    throw new OrganizerDatabaseError(`Failed to update invoice: ${error.message}`);
  }

  return data as Record<string, unknown>;
}

interface InvoiceListInput {
  bookingId: string;
  authHeader: string | null;
  organizationId?: string | null;
}

interface InvoiceListItem {
  id: string;
  invoice_number: string;
  type: string;
  created_at: string;
}

export async function listInvoices(input: InvoiceListInput): Promise<InvoiceListItem[]> {
  if (!input.bookingId) {
    throw new OrganizerValidationError('Booking ID is required');
  }

  const { organizationId } = await authenticateOrganizer(input.authHeader, input.organizationId);

  await verifyBookingAccess({
    bookingId: input.bookingId,
    organizationId,
  });

  const { data, error } = await getSupabaseAdmin()
    .from('invoices')
    .select('id, invoice_number, type, created_at')
    .eq('booking_id', input.bookingId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new OrganizerDatabaseError(`Failed to list invoices: ${error.message}`);
  }

  return (data ?? []) as InvoiceListItem[];
}
