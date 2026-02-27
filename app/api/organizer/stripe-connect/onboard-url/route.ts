import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';

import type { NextRequest} from 'next/server';

export async function GET(req: NextRequest) {
  try {
    // Validate environment variables first
    if (!process.env.STRIPE_SECRET_KEY) {
      console.error('[stripe-connect/onboard-url] STRIPE_SECRET_KEY is not set');
      return NextResponse.json(
        { error: 'Stripe configuration error - STRIPE_SECRET_KEY missing' },
        { status: 500 },
      );
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      console.error('[stripe-connect/onboard-url] Supabase environment variables missing');
      return NextResponse.json({ error: 'Database configuration error' }, { status: 500 });
    }

    // Create admin client for database operations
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

    // Initialize Stripe client
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      apiVersion: '2023-10-16',
    });

    // Get access token from Authorization header
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.log('[stripe-connect/onboard-url] No authorization header found');
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 },
      );
    }

    const accessToken = authHeader.substring(7); // Remove 'Bearer ' prefix

    // Create Supabase client to verify user with token
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    // Verify user with access token
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      console.log('[stripe-connect/onboard-url] Auth failed:', authError);
      return NextResponse.json(
        { error: 'Unauthorized', details: authError?.message },
        { status: 401 },
      );
    }

    // Get user from database to find organisation_id
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('role, organisatie_id')
      .eq('auth_user_id', user.id)
      .single();

    if (dbError || !dbUser) {
      console.log('[stripe-connect/onboard-url] User not found in database:', dbError);
      return NextResponse.json(
        { error: 'Unauthorized - User not found in database' },
        { status: 401 },
      );
    }

    // Check if user is organisator or admin
    const { hasAnyRole } = await import('@/lib/roleUtils');
    if (!hasAnyRole(dbUser.role, ['organisator', 'admin'])) {
      return NextResponse.json(
        { error: 'Unauthorized - Organisator or admin access required' },
        { status: 403 },
      );
    }

    if (!dbUser.organisatie_id) {
      return NextResponse.json({ error: 'No organisation found for this user' }, { status: 400 });
    }

    // Check if organisation already has a stripe_account_id
    const { data: organisation, error: orgError } = await supabaseAdmin
      .from('organisaties')
      .select('stripe_account_id')
      .eq('id', dbUser.organisatie_id)
      .single();

    if (orgError) {
      console.error('[stripe-connect/onboard-url] Error fetching organisation:', orgError);
      return NextResponse.json(
        { error: 'Failed to fetch organisation', details: orgError.message },
        { status: 500 },
      );
    }

    let connectedAccountId = organisation?.stripe_account_id;

    // If no Stripe account exists, create one
    if (!connectedAccountId) {
      const account = await stripe.accounts.create({
        type: 'standard',
        country: 'NL', // Default to Netherlands, can be made configurable
        email: user.email || undefined,
        metadata: {
          organisation_id: dbUser.organisatie_id,
          user_id: user.id,
        },
      });

      connectedAccountId = account.id;

      // Save the Stripe account ID to the database atomically
      const { error: updateError } = await supabaseAdmin
        .from('organisaties')
        .update({ stripe_account_id: connectedAccountId })
        .eq('id', dbUser.organisatie_id);

      if (updateError) {
        console.error('[stripe-connect/onboard-url] Error saving Stripe account ID:', updateError);
        return NextResponse.json(
          { error: 'Failed to save Stripe account ID', details: updateError.message },
          { status: 500 },
        );
      }
    }

    // Get base URL for return URLs
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
    // Include organisation_id in state parameter for security
    const returnUrl = `${baseUrl}/dashboard/organisator/mijn-organisatie?stripe_connect=success&state=${dbUser.organisatie_id}`;
    const refreshUrl = `${baseUrl}/dashboard/organisator/mijn-organisatie?stripe_connect=refresh&state=${dbUser.organisatie_id}`;

    // Create Account Link with the connected account ID
    // The state parameter (organisation_id) will be passed back in the callback for security
    const accountLink = await stripe.accountLinks.create({
      account: connectedAccountId,
      refresh_url: refreshUrl,
      return_url: returnUrl,
      type: 'account_onboarding',
    });

    return NextResponse.json({
      url: accountLink.url,
      expires_at: accountLink.expires_at,
    });
  } catch (error) {
    console.error('[stripe-connect/onboard-url] Error:', error);
    return NextResponse.json(
      {
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
