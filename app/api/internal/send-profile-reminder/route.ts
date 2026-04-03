import { NextRequest, NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { getOrganizationBranding } from '@/lib/actions/branding';
import { apiError, API_ERRORS } from '@/lib/helpers/api-error';
import { sendBrandedProfileReminder } from '@/lib/email';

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
      tokenId,
      customerEmail,
      customerName,
      bookingNumber,
      completionLink,
      expiresInHours,
      organisationId,
    } = body;

    if (
      !customerEmail ||
      !customerName ||
      !bookingNumber ||
      !completionLink ||
      typeof expiresInHours !== 'number' ||
      !organisationId
    ) {
      return NextResponse.json(
        {
          error:
            'Missing required fields: customerEmail, customerName, bookingNumber, completionLink, expiresInHours, organisationId are required',
        },
        { status: 400 },
      );
    }

    console.log(
      `[Internal API] Sending profile reminder to ${customerEmail} (expires in ${expiresInHours} hours)`,
    );

    // Get organization branding
    const { branding, error: brandingError } = await getOrganizationBranding(organisationId);

    if (brandingError) {
      console.warn(
        `[Internal API] Could not load branding for org ${organisationId}: ${brandingError}`,
      );
      // Continue with default branding
    }

    // Send branded reminder email
    const emailResult = await sendBrandedProfileReminder({
      to: customerEmail,
      customerName,
      bookingNumber,
      completionLink,
      expiresInHours,
      branding,
      organisationId: organisationId, // From request body
    });

    if (!emailResult.success) {
      console.error('[Internal API] Failed to send email:', emailResult.error);
      return apiError('Failed to send email', 500, emailResult.error, 'send-profile-reminder');
    }

    console.log(`[Internal API] Profile reminder email sent successfully to ${customerEmail}`);

    return NextResponse.json(
      {
        success: true,
        message: 'Profile reminder email sent successfully',
        email: customerEmail,
      },
      { status: 200 },
    );
  } catch (error: any) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'send-profile-reminder');
  }
}
