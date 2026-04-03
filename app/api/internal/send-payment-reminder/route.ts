import { NextRequest, NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { getOrganizationBranding } from '@/lib/actions/branding';
import { apiError, API_ERRORS } from '@/lib/helpers/api-error';
import { sendBrandedPaymentReminder } from '@/lib/email';

// Initialize Supabase admin client (service role for internal API)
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

export async function POST(request: NextRequest) {
  try {
    // Security check: Verify admin secret
    const adminSecret = request.headers.get('x-admin-secret');
    const expectedSecret = process.env.ADMIN_SECRET;
    if (!expectedSecret) {
      console.error('[Internal API] ADMIN_SECRET not configured');
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    if (!adminSecret || adminSecret !== expectedSecret) {
      return NextResponse.json({ error: 'Unauthorized: Invalid admin secret' }, { status: 401 });
    }

    // Parse request body
    const body = await request.json();
    const {
      bookingId,
      customerEmail,
      customerName,
      bookingNumber,
      tripName,
      startDate,
      outstandingBalance,
      organisationId,
    } = body;

    if (
      !customerEmail ||
      !customerName ||
      !bookingNumber ||
      !tripName ||
      !startDate ||
      typeof outstandingBalance !== 'number' ||
      !organisationId
    ) {
      return NextResponse.json(
        {
          error:
            'Missing required fields: customerEmail, customerName, bookingNumber, tripName, startDate, outstandingBalance, organisationId are required',
        },
        { status: 400 },
      );
    }

    console.log(
      `[Internal API] Sending payment reminder to ${customerEmail} for booking ${bookingNumber} (outstanding: €${outstandingBalance.toFixed(2)})`,
    );

    // Get organization branding
    const { branding, error: brandingError } = await getOrganizationBranding(organisationId);

    if (brandingError) {
      console.warn(
        `[Internal API] Could not load branding for org ${organisationId}: ${brandingError}`,
      );
      // Continue with default branding
    }

    // Format outstanding balance as currency
    const outstandingBalanceFormatted = new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
    }).format(outstandingBalance);

    // Generate payment link (dashboard link - can be customized)
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://app.rihlaah.com';
    const paymentLink = `${siteUrl}/dashboard/reiziger`; // Default dashboard link

    // Send branded payment reminder email
    const emailResult = await sendBrandedPaymentReminder({
      to: customerEmail,
      customerName,
      bookingNumber,
      tripName,
      startDate,
      outstandingBalance: outstandingBalanceFormatted,
      paymentLink,
      branding,
      organisationId: organisationId, // From request body
    });

    if (!emailResult.success) {
      console.error('[Internal API] Failed to send email:', emailResult.error);
      return apiError('Failed to send email', 500, emailResult.error, 'send-payment-reminder');
    }

    console.log(`[Internal API] Payment reminder email sent successfully to ${customerEmail}`);

    return NextResponse.json(
      {
        success: true,
        message: 'Payment reminder email sent successfully',
        email: customerEmail,
      },
      { status: 200 },
    );
  } catch (error: any) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'send-payment-reminder');
  }
}
