'use server';

import { createClient } from '@supabase/supabase-js';

import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedInvoiceEmail,sendInvoiceEmail } from '@/lib/email';

import type { InvoiceLine } from '@/emails/InvoiceEmail';

interface EmailInvoiceResult {
  success: boolean;
  message: string;
  email?: string;
}

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  },
);

/**
 * Helper functie om factuurregels te genereren op basis van booking_pilgrims
 * Exact dezelfde logica als de PDF factuur pagina
 */
function generateInvoiceLinesFromPilgrims(
  bookingPilgrims:
    | Array<{ person_type_label: string | null; preferred_roomtype: string | null }>
    | undefined,
  roomSelection: any[] | undefined,
  extrasSelection: any[] | undefined,
): InvoiceLine[] {
  const invoiceLines: InvoiceLine[] = [];

  if (!bookingPilgrims || bookingPilgrims.length === 0) {
    return invoiceLines;
  }

  // Groepeer pelgrims op person_type_label + preferred_roomtype
  const grouped = new Map<string, { count: number; personTypeLabel: string; roomType: string }>();

  // Tel baby's apart (zij hebben geen preferred_roomtype)
  let babyCount = 0;

  bookingPilgrims.forEach((pilgrim) => {
    const personTypeLabel = pilgrim.person_type_label || 'Volwassenen';
    const roomType = pilgrim.preferred_roomtype || '';

    // Check of dit een baby is (geen roomtype en person_type_label bevat "Baby")
    const isBaby =
      !roomType &&
      (personTypeLabel.toLowerCase().includes('baby') ||
        personTypeLabel.toLowerCase().includes("baby's"));

    if (isBaby) {
      babyCount++;
      return; // Skip verder verwerken, baby's worden apart toegevoegd
    }

    if (!roomType) {return;} // Skip andere pelgrims zonder roomtype

    const key = `${personTypeLabel}|${roomType}`;
    const existing = grouped.get(key);

    if (existing) {
      existing.count++;
    } else {
      grouped.set(key, {
        count: 1,
        personTypeLabel,
        roomType,
      });
    }
  });

  // Converteer naar array en genereer factuurregels
  grouped.forEach((group) => {
    // Zoek de prijs uit room_selection op basis van room_type_label
    const roomSelectionItem = roomSelection?.find(
      (room: any) => room.room_type_label === group.roomType,
    );

    const unitPrice = roomSelectionItem?.unit_price_per_person || 0;

    // Converteer person_type_label van meervoud naar enkelvoud voor weergave
    let displayPersonType = group.personTypeLabel;
    if (displayPersonType === 'Volwassenen') {
      displayPersonType = 'Volwassene';
    } else if (displayPersonType === 'Kinderen') {
      displayPersonType = 'Kind';
    } else if (displayPersonType.endsWith('en')) {
      displayPersonType = displayPersonType.slice(0, -2);
    }

    const label = `${displayPersonType} - ${group.roomType}`;

    invoiceLines.push({
      description: label,
      quantity: group.count,
      unitPrice,
      total: group.count * unitPrice,
    });
  });

  // Voeg baby's toe als aparte regel (prijs is €0 omdat baby's geen kamer nodig hebben)
  if (babyCount > 0) {
    invoiceLines.push({
      description: 'Baby (op kamer bij ouders)',
      quantity: babyCount,
      unitPrice: 0, // Baby's hebben geen prijs
      total: 0,
    });
  }

  // Voeg extras toe
  if (extrasSelection && Array.isArray(extrasSelection)) {
    for (const extra of extrasSelection) {
      const extraName = extra.name || extra.extra_name || 'Extra';
      const quantity = extra.quantity || 1;
      const unitPrice = extra.unit_price || extra.price_per_person || 0;
      const total = extra.total_price || quantity * unitPrice;

      invoiceLines.push({
        description: extraName,
        quantity,
        unitPrice,
        total,
      });
    }
  }

  return invoiceLines;
}

/**
 * Send invoice email to customer using the branded EmailLayout template
 */
export async function emailInvoiceToCustomer(
  bookingId: string,
  invoiceId: string,
  pdfBase64: string,
): Promise<EmailInvoiceResult> {
  try {
    console.log(`[emailInvoice] Starting email for booking: ${bookingId}, invoice: ${invoiceId}`);

    // 1. Fetch invoice data
    const { data: invoice, error: invoiceError } = await supabaseAdmin
      .from('invoices')
      .select('id, invoice_number, total_amount, type, invoice_date, created_at')
      .eq('id', invoiceId)
      .eq('booking_id', bookingId)
      .single();

    if (invoiceError || !invoice) {
      console.error('[emailInvoice] Error fetching invoice:', invoiceError);
      return { success: false, message: 'Factuur niet gevonden.' };
    }

    // 2. Fetch booking data with room_selection and extras_selection
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select('id, booking_number, organisation_id, total_amount, room_selection, extras_selection')
      .eq('id', bookingId)
      .single();

    if (bookingError || !booking) {
      console.error('[emailInvoice] Error fetching booking:', bookingError);
      return { success: false, message: 'Boeking niet gevonden.' };
    }

    // 3. Fetch ALL booking_pilgrims (for invoice line generation)
    const { data: allPilgrims, error: allPilgrimsError } = await supabaseAdmin
      .from('booking_pilgrims')
      .select('person_type_label, preferred_roomtype')
      .eq('booking_id', bookingId);

    if (allPilgrimsError) {
      console.error('[emailInvoice] Error fetching all pilgrims:', allPilgrimsError);
    }

    // 4. Fetch main booker (hoofdboeker)
    const { data: mainPilgrim, error: pilgrimError } = await supabaseAdmin
      .from('booking_pilgrims')
      .select('first_name, last_name, email')
      .eq('booking_id', bookingId)
      .eq('type', 'main')
      .single();

    if (pilgrimError || !mainPilgrim) {
      console.error('[emailInvoice] Error fetching main pilgrim:', pilgrimError);
      return { success: false, message: 'Hoofdboeker niet gevonden.' };
    }

    if (!mainPilgrim.email) {
      return { success: false, message: 'Hoofdboeker heeft geen e-mailadres.' };
    }

    // 5. Fetch trip name for invoice lines
    const { data: tripData } = await supabaseAdmin
      .from('bookings')
      .select('trip:trips(reisnaam)')
      .eq('id', bookingId)
      .single();

    const tripName = (tripData?.trip as any)?.reisnaam || '';

    // 6. Get branding for this organisation
    const { branding } = await getOrganizationBranding(booking.organisation_id);

    // 7. Convert base64 PDF to Buffer
    const pdfBuffer = Buffer.from(pdfBase64, 'base64');

    // 8. Build invoice lines - exact same logic as PDF
    const isCreditNote = invoice.type === 'credit_note';
    let invoiceLines: InvoiceLine[] = [];

    if (isCreditNote) {
      // Credit note: show crediting line
      invoiceLines.push({
        description: `Creditering factuur ${booking.booking_number}`,
        quantity: 1,
        unitPrice: Math.abs(invoice.total_amount || 0),
        total: Math.abs(invoice.total_amount || 0),
      });
    } else {
      // Regular invoice: generate lines from booking_pilgrims (same as PDF)
      invoiceLines = generateInvoiceLinesFromPilgrims(
        allPilgrims || [],
        booking.room_selection as any[],
        booking.extras_selection as any[],
      );
    }

    // Fallback: if no lines, add a single summary line
    if (invoiceLines.length === 0) {
      invoiceLines.push({
        description: tripName || 'Reis',
        quantity: 1,
        unitPrice: Math.abs(invoice.total_amount || booking.total_amount || 0),
        total: Math.abs(invoice.total_amount || booking.total_amount || 0),
      });
    }

    // 9. Format invoice date
    const invoiceDate = invoice.invoice_date
      ? new Date(invoice.invoice_date).toLocaleDateString('nl-NL')
      : new Date(invoice.created_at).toLocaleDateString('nl-NL');

    // 10. Send branded email
    const customerName =
      `${mainPilgrim.first_name || ''} ${mainPilgrim.last_name || ''}`.trim() || 'Klant';

    const emailResult = await sendBrandedInvoiceEmail({
      to: mainPilgrim.email,
      customerName,
      invoiceNumber: invoice.invoice_number,
      invoiceDate,
      bookingNumber: booking.booking_number,
      lines: invoiceLines,
      totalAmount: Math.abs(invoice.total_amount || booking.total_amount || 0),
      isCreditNote,
      pdfBuffer,
      branding,
      organisationId: booking.organisation_id, // From booking context
    });

    if (!emailResult.success) {
      console.error('[emailInvoice] Error sending email:', emailResult.error);
      return { success: false, message: 'Fout bij het versturen van de e-mail.' };
    }

    console.log(`[emailInvoice] Branded invoice email sent to: ${mainPilgrim.email}`);
    return {
      success: true,
      message: `${isCreditNote ? 'Creditnota' : 'Factuur'} verstuurd naar ${mainPilgrim.email}`,
      email: mainPilgrim.email,
    };
  } catch (error: any) {
    console.error('[emailInvoice] Unexpected error:', error);
    return { success: false, message: error.message || 'Er is een onverwachte fout opgetreden.' };
  }
}

/**
 * Legacy function - sends plain HTML invoice email (kept for backwards compatibility)
 * @deprecated Use emailInvoiceToCustomer instead
 */
export async function emailInvoiceToCustomerLegacy(
  bookingId: string,
  invoiceId: string,
  pdfBase64: string,
): Promise<EmailInvoiceResult> {
  try {
    const { data: invoice } = await supabaseAdmin
      .from('invoices')
      .select('id, invoice_number, total_amount, type')
      .eq('id', invoiceId)
      .eq('booking_id', bookingId)
      .single();

    if (!invoice) {
      return { success: false, message: 'Factuur niet gevonden.' };
    }

    const { data: booking } = await supabaseAdmin
      .from('bookings')
      .select('id, booking_number, organisation_id')
      .eq('id', bookingId)
      .single();

    if (!booking) {
      return { success: false, message: 'Boeking niet gevonden.' };
    }

    const { data: mainPilgrim } = await supabaseAdmin
      .from('booking_pilgrims')
      .select('first_name, last_name, email')
      .eq('booking_id', bookingId)
      .eq('type', 'main')
      .single();

    if (!mainPilgrim?.email) {
      return { success: false, message: 'Hoofdboeker heeft geen e-mailadres.' };
    }

    const { data: organisation } = await supabaseAdmin
      .from('organisaties')
      .select('id, bedrijfsnaam, email, telefoon')
      .eq('id', booking.organisation_id)
      .single();

    if (!organisation) {
      return { success: false, message: 'Organisatie niet gevonden.' };
    }

    const pdfBuffer = Buffer.from(pdfBase64, 'base64');
    const totalAmount = new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
    }).format(Math.abs(invoice.total_amount || 0));

    const customerName =
      `${mainPilgrim.first_name || ''} ${mainPilgrim.last_name || ''}`.trim() || 'Klant';

    const emailResult = await sendInvoiceEmail({
      to: mainPilgrim.email,
      customerName,
      invoiceNumber: invoice.invoice_number,
      bookingNumber: booking.booking_number,
      totalAmount,
      pdfBuffer,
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
  } catch (error: any) {
    return { success: false, message: error.message || 'Er is een onverwachte fout opgetreden.' };
  }
}
