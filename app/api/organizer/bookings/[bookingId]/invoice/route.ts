import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { getSupabaseAdmin } from '@/lib/database';

import type { NextRequest} from 'next/server';

// Create admin client for database operations
const supabaseAdmin = getSupabaseAdmin();

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
) {
  try {
    const { bookingId } = await params;

    if (!bookingId) {
      return NextResponse.json({ error: 'Booking ID is required' }, { status: 400 });
    }

    // Get access token from Authorization header
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 },
      );
    }

    const accessToken = authHeader.substring(7);

    // Verify user with access token
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized', details: authError?.message },
        { status: 401 },
      );
    }

    // Get user's organisation_id
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('organisatie_id')
      .eq('auth_user_id', user.id)
      .single();

    if (dbError || !dbUser || !dbUser.organisatie_id) {
      return NextResponse.json({ error: 'User organisation not found' }, { status: 403 });
    }

    // Get booking and verify it belongs to the user's organisation
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select(
        `
        id,
        booking_number,
        organisation_id,
        trip_id,
        total_amount,
        room_selection,
        extras_selection,
        discount_amount,
        discount_code_id,
        created_at
      `,
      )
      .eq('id', bookingId)
      .eq('organisation_id', dbUser.organisatie_id)
      .single();

    if (bookingError || !booking) {
      return NextResponse.json({ error: 'Booking not found or access denied' }, { status: 404 });
    }

    // Check if a specific invoice_id is requested via query parameter
    const { searchParams } = new URL(req.url);
    const invoiceId = searchParams.get('invoice_id');

    let invoice;
    if (invoiceId) {
      // Fetch specific invoice (could be credit note)
      const { data: specificInvoice, error: invoiceError } = await supabaseAdmin
        .from('invoices')
        .select('*')
        .eq('id', invoiceId)
        .eq('booking_id', bookingId)
        .maybeSingle();

      if (invoiceError) {
        console.error('[invoice] Error fetching invoice:', invoiceError);
        return NextResponse.json(
          { error: 'Failed to fetch invoice', details: invoiceError.message },
          { status: 500 },
        );
      }

      if (!specificInvoice) {
        return NextResponse.json({ error: 'Invoice not found' }, { status: 404 });
      }

      invoice = specificInvoice;
    } else {
      // Get default invoice (type = 'invoice')
      // NOTE: Invoices are now created automatically by database triggers when booking is confirmed
      // We no longer create invoices on-read
      const { data: existingInvoice, error: invoiceError } = await supabaseAdmin
        .from('invoices')
        .select('*')
        .eq('booking_id', bookingId)
        .eq('type', 'invoice')
        .maybeSingle();

      if (invoiceError) {
        console.error('[invoice] Error fetching invoice:', invoiceError);
        return NextResponse.json(
          { error: 'Failed to fetch invoice', details: invoiceError.message },
          { status: 500 },
        );
      }

      // If invoice doesn't exist, return 404
      // Invoice should be created automatically by trigger when booking is confirmed
      if (!existingInvoice) {
        return NextResponse.json(
          { error: 'Factuur is nog niet gegenereerd. Wacht tot de boeking bevestigd is.' },
          { status: 404 },
        );
      }

      invoice = existingInvoice;
    }

    // Get booking_pilgrims with preferred_roomtype for invoice line generation
    // Note: person_type_label may not exist in database yet - query without it first
    let bookingPilgrims: any[] | null = null;
    try {
      // Query without person_type_label first (safer - column may not exist)
      const { data, error: pilgrimsError } = await supabaseAdmin
        .from('booking_pilgrims')
        .select(
          'id, first_name, last_name, email, phone, type, preferred_roomtype, address, postal_code, city',
        )
        .eq('booking_id', bookingId);

      if (pilgrimsError) {
        console.error('[invoice] Error fetching booking pilgrims:', pilgrimsError);
        // Don't fail the request if pilgrims can't be fetched, just log the error
      } else {
        bookingPilgrims = data || null;

        // Try to enrich with person_type_label if column exists (optional)
        if (bookingPilgrims && bookingPilgrims.length > 0) {
          try {
            const { data: enrichedData, error: enrichError } = await supabaseAdmin
              .from('booking_pilgrims')
              .select('id, person_type_label')
              .eq('booking_id', bookingId)
              .in(
                'id',
                bookingPilgrims.map((p: any) => p.id),
              );

            if (!enrichError && enrichedData) {
              // Merge person_type_label into existing data
              const enrichedMap = new Map(
                enrichedData.map((p: any) => [p.id, p.person_type_label]),
              );
              bookingPilgrims = bookingPilgrims.map((p: any) => ({
                ...p,
                person_type_label: enrichedMap.get(p.id) || null,
              }));
            }
          } catch (enrichError) {
            // Ignore if person_type_label doesn't exist - not critical
            console.warn(
              '[invoice] Could not enrich with person_type_label (column may not exist):',
              enrichError,
            );
          }
        }
      }
    } catch (error) {
      console.error('[invoice] Exception fetching booking pilgrims:', error);
      // Continue without booking_pilgrims data - will fallback to room_selection
    }

    // Get main booker (hoofdboeker) from booking_pilgrims
    const mainPilgrim = bookingPilgrims?.find((bp: any) => bp.type === 'main');

    // Get organisation details - use organisation_id from booking to ensure consistency
    const organisationId = booking.organisation_id || dbUser.organisatie_id;

    console.log('[invoice] Organisation ID from booking:', booking.organisation_id);
    console.log('[invoice] Organisation ID from user:', dbUser.organisatie_id);
    console.log('[invoice] Final organisation ID:', organisationId);

    if (!organisationId) {
      console.error('[invoice] No organisation_id found in booking or user');
      return NextResponse.json({ error: 'Organisation ID not found' }, { status: 404 });
    }

    const { data: organisation, error: orgError } = await supabaseAdmin
      .from('organisaties')
      .select(
        'id, bedrijfsnaam, adres, postcode, plaats, telefoon, email, kvk_nummer, btw_nummer, iban',
      )
      .eq('id', organisationId)
      .maybeSingle();

    if (orgError) {
      console.error('[invoice] Error fetching organisation:', orgError);
      console.error('[invoice] Organisation ID used:', organisationId);
      return NextResponse.json(
        { error: 'Organisation not found', details: orgError.message },
        { status: 404 },
      );
    }

    if (!organisation) {
      console.error('[invoice] Organisation not found for ID:', organisationId);
      console.error('[invoice] Booking organisation_id:', booking.organisation_id);
      console.error('[invoice] User organisatie_id:', dbUser.organisatie_id);
      return NextResponse.json(
        {
          error: 'Organisation not found',
          details: `No organisation found with ID: ${organisationId}`,
        },
        { status: 404 },
      );
    }

    console.log('[invoice] Organisation found:', organisation.bedrijfsnaam);

    // Get organisation booking settings for branding
    const { data: orgSettings, error: settingsError } = await supabaseAdmin
      .from('organization_booking_settings')
      .select('branding_logo_url, branding_button_color')
      .eq('organisatie_id', organisationId)
      .maybeSingle();

    if (settingsError) {
      console.error('[invoice] Error fetching org settings:', settingsError);
    }

    // Get trip data for trip name
    let trip = null;
    if (booking.trip_id) {
      const { data: tripData, error: tripError } = await supabaseAdmin
        .from('trips')
        .select('id, reisnaam')
        .eq('id', booking.trip_id)
        .maybeSingle();

      if (tripError) {
        console.error('[invoice] Error fetching trip:', tripError);
      } else {
        trip = tripData;
      }
    }

    // Get discount code name if discount_code_id exists
    let discountCodeName: string | null = null;
    if (booking.discount_code_id) {
      const { data: discountCode, error: discountError } = await supabaseAdmin
        .from('discount_codes')
        .select('code')
        .eq('id', booking.discount_code_id)
        .maybeSingle();

      if (discountError) {
        console.error('[invoice] Error fetching discount code:', discountError);
      } else if (discountCode) {
        discountCodeName = discountCode.code;
      }
    }

    // Fetch refund payments and original invoice if this is a credit note
    let refundTotal = 0;
    let originalInvoiceNumber: string | null = null;
    if (invoice.type === 'credit_note') {
      // Fetch refund payments
      const { data: refundPayments, error: refundsError } = await supabaseAdmin
        .from('booking_payments')
        .select('amount')
        .eq('booking_id', bookingId)
        .eq('payment_type', 'refund')
        .lt('amount', 0); // Negative amounts

      if (refundsError) {
        console.error('[invoice] Error fetching refund payments:', refundsError);
      } else if (refundPayments && refundPayments.length > 0) {
        // Sum up all refund amounts (they are negative, so we take absolute value)
        refundTotal = refundPayments.reduce((sum, p) => sum + Math.abs(Number(p.amount)), 0);
      }

      // Fetch original invoice (type='invoice') for this booking to get its invoice_number
      const { data: originalInvoice, error: originalInvoiceError } = await supabaseAdmin
        .from('invoices')
        .select('invoice_number')
        .eq('booking_id', bookingId)
        .eq('type', 'invoice')
        .maybeSingle();

      if (originalInvoiceError) {
        console.error('[invoice] Error fetching original invoice:', originalInvoiceError);
      } else if (originalInvoice) {
        originalInvoiceNumber = originalInvoice.invoice_number;
      }
    }

    // Get invoice amounts from invoice record (snapshots)
    // For invoices: use invoice.total_amount if available, otherwise fallback to booking.total_amount
    // For credit notes: use invoice.total_amount (negative) and invoice.correction_amount
    const invoiceTotalAmount =
      invoice.total_amount !== null && invoice.total_amount !== undefined
        ? Number(invoice.total_amount)
        : null;
    const invoiceCorrectionAmount =
      invoice.correction_amount !== null && invoice.correction_amount !== undefined
        ? Number(invoice.correction_amount)
        : 0;

    // Determine total amount for display
    // For credit notes: total_amount is negative, correction_amount is positive
    // For invoices: use invoice.total_amount or booking.total_amount
    let displayTotal: number;
    if (invoice.type === 'credit_note') {
      // Credit note: sum of total_amount (negative) + correction_amount (positive)
      displayTotal = (invoiceTotalAmount || 0) + invoiceCorrectionAmount;
    } else {
      // Invoice: use invoice.total_amount if available, otherwise booking.total_amount
      displayTotal =
        invoiceTotalAmount !== null ? invoiceTotalAmount : Number(booking.total_amount) || 0;
    }

    // Format invoice date (use invoice_date column, fallback to created_at)
    const invoiceDateValue = invoice.invoice_date || invoice.created_at;
    const invoiceDate = invoiceDateValue
      ? new Date(invoiceDateValue).toLocaleDateString('nl-NL', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        })
      : new Date().toLocaleDateString('nl-NL', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        });

    return NextResponse.json({
      invoice: {
        id: invoice.id,
        invoice_number: invoice.invoice_number,
        type: invoice.type || 'invoice',
        total_amount: invoiceTotalAmount,
        correction_amount: invoiceCorrectionAmount,
        invoice_date: invoice.invoice_date || invoice.created_at,
        created_at: invoice.created_at,
        updated_at: invoice.updated_at,
      },
      booking: {
        id: booking.id,
        booking_number: booking.booking_number,
        total_amount: booking.total_amount,
        room_selection: booking.room_selection,
        extras_selection: booking.extras_selection,
        discount_amount: booking.discount_amount || null,
        discount_code_id: booking.discount_code_id || null,
        created_at: booking.created_at,
        booking_pilgrims: bookingPilgrims || [], // Include booking_pilgrims for invoice line generation
      },
      customer: mainPilgrim
        ? {
            first_name: mainPilgrim.first_name,
            last_name: mainPilgrim.last_name,
            email: mainPilgrim.email,
            phone: mainPilgrim.phone,
            address: mainPilgrim.address || null,
            postal_code: mainPilgrim.postal_code || null,
            city: mainPilgrim.city || null,
          }
        : null,
      organisation: {
        id: organisation.id,
        bedrijfsnaam: organisation.bedrijfsnaam,
        adres: organisation.adres,
        postcode: organisation.postcode,
        plaats: organisation.plaats,
        telefoon: organisation.telefoon,
        email: organisation.email,
        kvk_nummer: organisation.kvk_nummer,
        btw_nummer: organisation.btw_nummer,
        bankrekening: organisation.iban || null,
      },
      branding: {
        logo_url: orgSettings?.branding_logo_url || null,
        button_color: orgSettings?.branding_button_color || null,
      },
      amounts: {
        total: displayTotal,
      },
      trip: trip
        ? {
            id: trip.id,
            reisnaam: trip.reisnaam,
          }
        : null,
      discount_code_name: discountCodeName,
      invoice_date: invoiceDate,
      original_invoice_number: originalInvoiceNumber, // For credit notes: the invoice number of the original invoice being credited
    });
  } catch (error) {
    console.error('[invoice] Exception:', error);
    return NextResponse.json(
      {
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
) {
  try {
    const { bookingId } = await params;
    const body = await req.json();
    const { invoice_number } = body;

    if (!invoice_number || typeof invoice_number !== 'string') {
      return NextResponse.json(
        { error: 'invoice_number is required and must be a string' },
        { status: 400 },
      );
    }

    // Get access token from Authorization header
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 },
      );
    }

    const accessToken = authHeader.substring(7);

    // Verify user with access token
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized', details: authError?.message },
        { status: 401 },
      );
    }

    // Get user's organisation_id
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('organisatie_id')
      .eq('auth_user_id', user.id)
      .single();

    if (dbError || !dbUser || !dbUser.organisatie_id) {
      return NextResponse.json({ error: 'User organisation not found' }, { status: 403 });
    }

    // Verify booking belongs to user's organisation
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select('id, organisation_id')
      .eq('id', bookingId)
      .eq('organisation_id', dbUser.organisatie_id)
      .single();

    if (bookingError || !booking) {
      return NextResponse.json({ error: 'Booking not found or access denied' }, { status: 404 });
    }

    // Update invoice number
    const { data: updatedInvoice, error: updateError } = await supabaseAdmin
      .from('invoices')
      .update({ invoice_number })
      .eq('booking_id', bookingId)
      .select()
      .single();

    if (updateError) {
      console.error('[invoice] Error updating invoice:', updateError);
      return NextResponse.json(
        { error: 'Failed to update invoice', details: updateError.message },
        { status: 500 },
      );
    }

    return NextResponse.json({
      invoice: updatedInvoice,
    });
  } catch (error) {
    console.error('[invoice] Exception:', error);
    return NextResponse.json(
      {
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
