import { fetchPersonTypesForTrip } from '@/lib/repositories/person-type-settings-repository';
import { resolveBookingPersonTypes } from '@/lib/services/booking/booking-line-builder';
import {
  buildInvoiceLinesFromSnapshot,
  isInvoiceSnapshot,
} from '@/lib/services/invoice/invoice-snapshot-lines';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { DEFAULT_ORGANIZATION_TIME_ZONE } from '@/lib/utils/date-time';

import { authenticateOrganizer } from './organizer-auth';
import {
  OrganizerDatabaseError,
  OrganizerNotFoundError,
  OrganizerValidationError,
} from './organizer-service-errors';

import type { InvoiceSnapshot } from '@/lib/services/invoice/invoice-snapshot-lines';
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
  // Lines built from the frozen invoice snapshot; null for legacy invoices
  // (and credit notes), where the page derives the lines from `booking`.
  lines: SnapshotViewLine[] | null;
}

interface SnapshotViewLine {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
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

async function fetchCurrentInvoiceViaRpc(
  bookingId: string,
): Promise<Record<string, unknown> | null> {
  try {
    const { data, error } = await getSupabaseAdmin().rpc('booking_current_invoice', {
      p_booking_id: bookingId,
    });
    if (error || !data || typeof data !== 'object') {
      return null;
    }
    const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | undefined;
    return row?.id ? row : null;
  } catch {
    return null;
  }
}

async function fetchLegacyDefaultInvoice(bookingId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from('invoices')
    .select('*')
    .eq('booking_id', bookingId)
    .eq('type', 'invoice')
    .maybeSingle();

  if (error) {
    throw new OrganizerDatabaseError(`Invoice query failed: ${error.message}`);
  }
  return data;
}

// The current invoice is the latest one no credit note references
// (booking_current_invoice). When the function is missing or fails, fall
// back to the single-invoice query so nothing crashes.
async function fetchDefaultInvoice(bookingId: string) {
  const data =
    (await fetchCurrentInvoiceViaRpc(bookingId)) ?? (await fetchLegacyDefaultInvoice(bookingId));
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

async function fetchCreditedInvoiceNumber(params: {
  bookingId: string;
  creditsInvoiceId: string | null;
}): Promise<string | null> {
  if (params.creditsInvoiceId) {
    const { data } = await getSupabaseAdmin()
      .from('invoices')
      .select('invoice_number')
      .eq('id', params.creditsInvoiceId)
      .maybeSingle();
    return data?.invoice_number ?? null;
  }
  // Legacy credit note without a link: the booking's only invoice.
  const { data } = await getSupabaseAdmin()
    .from('invoices')
    .select('invoice_number')
    .eq('booking_id', params.bookingId)
    .eq('type', 'invoice')
    .maybeSingle();
  return data?.invoice_number ?? null;
}

async function fetchCreditNoteData(params: { bookingId: string; creditsInvoiceId: string | null }) {
  const { bookingId } = params;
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

  return {
    refundTotal,
    originalInvoiceNumber: await fetchCreditedInvoiceNumber(params),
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
  const creditData = await fetchCreditNoteData({
    bookingId: params.bookingId,
    creditsInvoiceId: (params.invoice.credits_invoice_id as string | null) ?? null,
  });
  return creditData.originalInvoiceNumber;
}

// -----------------------------------------------------------
// Snapshot rendering (card #634): a frozen invoice renders from its snapshot
// -----------------------------------------------------------

function readSnapshot(invoice: Record<string, unknown>): InvoiceSnapshot | null {
  return isInvoiceSnapshot(invoice.snapshot) ? invoice.snapshot : null;
}

function applySnapshotToBooking(
  booking: Record<string, unknown>,
  snapshot: InvoiceSnapshot,
): Record<string, unknown> {
  const amounts = (snapshot.amounts ?? {}) as Record<string, number | undefined>;
  return {
    ...booking,
    booking_number: snapshot.booking_number,
    total_amount: amounts.total_amount ?? booking.total_amount,
    persons_amount: amounts.persons_amount ?? 0,
    persons_discount_amount: amounts.persons_discount_amount ?? 0,
    room_selection: snapshot.room_selection ?? [],
    extras_selection: snapshot.extras_selection ?? [],
    discount_amount: snapshot.discount?.amount || null,
    booking_pilgrims: (snapshot.pilgrims ?? []).map((pilgrim) => ({
      id: pilgrim.booking_pilgrim_id,
      person_type_label: pilgrim.person_type_label,
      preferred_roomtype: pilgrim.preferred_roomtype,
    })),
  };
}

function buildSnapshotCustomer(snapshot: InvoiceSnapshot) {
  const booker = snapshot.main_booker;
  if (!booker) {
    return null;
  }
  return {
    first_name: booker.first_name,
    last_name: booker.last_name,
    email: booker.email,
    phone: null,
    address: booker.address || null,
    postal_code: booker.postal_code || null,
    city: booker.city || null,
  };
}

function buildSnapshotLinesForPage(params: {
  invoice: Record<string, unknown>;
  snapshot: InvoiceSnapshot | null;
  personTypes: PersonTypeConfig[];
}): SnapshotViewLine[] | null {
  if (!params.snapshot || params.invoice.type === 'credit_note') {
    return null;
  }
  return buildInvoiceLinesFromSnapshot({
    snapshot: params.snapshot,
    personTypes: params.personTypes,
    invoiceTotal: Number(params.invoice.total_amount) || 0,
  });
}

interface InvoiceViewContext {
  invoice: Record<string, unknown>;
  booking: Record<string, unknown>;
  snapshot: InvoiceSnapshot | null;
  related: Awaited<ReturnType<typeof fetchRelatedData>>;
  personTypes: PersonTypeConfig[];
}

function resolveViewBooking(context: InvoiceViewContext) {
  const bookingRecord = context.snapshot
    ? applySnapshotToBooking(context.booking, context.snapshot)
    : context.booking;
  return buildBookingResponse({ booking: bookingRecord, pilgrims: context.related.pilgrims });
}

function resolveViewCustomer(context: InvoiceViewContext) {
  const snapshotCustomer = context.snapshot ? buildSnapshotCustomer(context.snapshot) : null;
  if (snapshotCustomer) {
    return snapshotCustomer;
  }
  return buildCustomerResponse(context.related.pilgrims.find((pilgrim) => pilgrim.type === 'main'));
}

function resolveViewTrip(context: InvoiceViewContext) {
  const trip = context.related.trip;
  if (!trip) {
    return null;
  }
  return { id: trip.id, trip_name: context.snapshot?.trip_name || trip.trip_name };
}

function resolveViewDiscountName(context: InvoiceViewContext): string | null {
  return context.snapshot
    ? (context.snapshot.discount?.code ?? null)
    : context.related.discountCodeName;
}

async function resolveViewPersonTypes(params: {
  booking: Record<string, unknown>;
  snapshot: InvoiceSnapshot | null;
}): Promise<PersonTypeConfig[]> {
  if (!params.snapshot) {
    return resolveInvoicePersonTypes(params.booking);
  }
  return resolveInvoicePersonTypes({
    ...params.booking,
    person_types_snapshot: params.snapshot.person_types_snapshot ?? null,
  });
}

// -----------------------------------------------------------
// Main service functions
// -----------------------------------------------------------

function buildInvoiceDataResult(
  context: InvoiceViewContext,
  extras: { amounts: InvoiceAmounts; originalInvoiceNumber: string | null },
): InvoiceDataResult {
  const { related } = context;
  return {
    invoice: buildInvoiceResponse({ invoice: context.invoice, amounts: extras.amounts }),
    booking: resolveViewBooking(context),
    customer: resolveViewCustomer(context),
    organization: buildOrganizationResponse(
      related.organization as unknown as Record<string, unknown>,
    ),
    branding: {
      logo_url: related.orgSettings?.branding_logo_url || null,
      button_color: related.orgSettings?.branding_button_color || null,
    },
    amounts: { total: extras.amounts.displayTotal },
    trip: resolveViewTrip(context),
    discount_code_name: resolveViewDiscountName(context),
    invoice_date: formatInvoiceDate(context.invoice),
    original_invoice_number: extras.originalInvoiceNumber,
    person_types: context.personTypes,
    lines: buildSnapshotLinesForPage(context),
  };
}

export async function getInvoiceData(input: InvoiceGetInput): Promise<InvoiceDataResult> {
  if (!input.bookingId) {
    throw new OrganizerValidationError('Booking ID is required');
  }

  const { organizationId } = await authenticateOrganizer(input.authHeader, input.organizationId);
  const booking = await verifyBookingAccess({ bookingId: input.bookingId, organizationId });

  const invoice = (
    input.invoiceId
      ? await fetchSpecificInvoice({ invoiceId: input.invoiceId, bookingId: input.bookingId })
      : await fetchDefaultInvoice(input.bookingId)
  ) as Record<string, unknown>;
  const bookingRecord = booking as unknown as Record<string, unknown>;
  const snapshot = readSnapshot(invoice);

  const related = await fetchRelatedData({
    bookingId: input.bookingId,
    booking: bookingRecord,
    organizationId,
  });
  const personTypes = await resolveViewPersonTypes({ booking: bookingRecord, snapshot });
  const amounts = calculateInvoiceAmounts({
    invoice,
    bookingTotalAmount: Number(booking.total_amount) || 0,
  });
  const originalInvoiceNumber = await resolveCreditNoteNumber({
    invoice,
    bookingId: input.bookingId,
  });

  return buildInvoiceDataResult(
    { invoice, booking: bookingRecord, snapshot, related, personTypes },
    { amounts, originalInvoiceNumber },
  );
}

interface InvoiceListInput {
  bookingId: string;
  authHeader: string | null;
  organizationId?: string | null;
}

export interface InvoiceListItem {
  id: string;
  invoice_number: string;
  type: string;
  created_at: string;
  invoice_date: string | null;
  total_amount: number | null;
  credits_invoice_id: string | null;
  is_current: boolean;
}

type InvoiceListRow = Omit<InvoiceListItem, 'is_current'>;

// Oldest first. Rows issued in one transaction share created_at; a credit note
// then comes before the invoice that replaces it, otherwise by number.
function compareInvoiceRows(left: InvoiceListRow, right: InvoiceListRow): number {
  const byDate = left.created_at.localeCompare(right.created_at);
  if (byDate !== 0) {
    return byDate;
  }
  if (left.type !== right.type) {
    return left.type === 'credit_note' ? -1 : 1;
  }
  return left.invoice_number.localeCompare(right.invoice_number);
}

function markCurrentInvoice(rows: InvoiceListRow[]): InvoiceListItem[] {
  const creditedIds = new Set(
    rows.filter((row) => row.type === 'credit_note').map((row) => row.credits_invoice_id),
  );
  const uncredited = rows.filter((row) => row.type === 'invoice' && !creditedIds.has(row.id));
  const currentId = uncredited[uncredited.length - 1]?.id ?? null;
  return rows.map((row) => ({ ...row, is_current: row.id === currentId }));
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
    .select('id, invoice_number, type, created_at, invoice_date, total_amount, credits_invoice_id')
    .eq('booking_id', input.bookingId)
    .order('created_at', { ascending: true });

  if (error) {
    throw new OrganizerDatabaseError(`Failed to list invoices: ${error.message}`);
  }

  const rows = ((data ?? []) as InvoiceListRow[]).map((row) => ({
    ...row,
    credits_invoice_id: row.credits_invoice_id ?? null,
  }));
  return markCurrentInvoice([...rows].sort(compareInvoiceRows));
}
