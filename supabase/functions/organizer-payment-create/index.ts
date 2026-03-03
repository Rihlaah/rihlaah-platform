// Edge Function: Organizer Payment Create
// POST /api/organizer/payments/create
// Creates a payment record for a booking (cash or online)

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  console.log('[PaymentCreate] Function started');
  console.log('[PaymentCreate] Request method:', req.method);
  console.log('[PaymentCreate] Request URL:', req.url);

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    console.log('[PaymentCreate] CORS preflight request');
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    console.log('[PaymentCreate] Method not allowed:', req.method);
    return new Response(JSON.stringify({ error: { message: 'Method not allowed' } }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 405,
    });
  }

  try {
    console.log('[PaymentCreate] Initializing Supabase client');
    // Initialize Supabase client with service role
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );
    console.log('[PaymentCreate] Supabase client initialized');

    // =====================================================
    // Step 1: Validate authentication
    // =====================================================
    console.log('[PaymentCreate] Step 1: Validating authentication');
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.error('[PaymentCreate] No authorization token found');
      return new Response(
        JSON.stringify({ error: { message: 'Unauthorized - No authorization token found' } }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 401,
        },
      );
    }

    const accessToken = authHeader.substring(7); // Remove 'Bearer ' prefix
    console.log('[PaymentCreate] Access token extracted (length):', accessToken.length);

    // Verify user with access token
    console.log('[PaymentCreate] Verifying user with access token');
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      console.error('[PaymentCreate] Auth error:', JSON.stringify(authError));
      return new Response(
        JSON.stringify({ error: { message: 'Unauthorized - Invalid or expired token' } }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 401,
        },
      );
    }

    console.log('[PaymentCreate] User authenticated - user.id:', user.id);

    // =====================================================
    // Step 2: Get user's organisation_id
    // =====================================================
    console.log("[PaymentCreate] Step 2: Getting user's organisation_id");
    const { data: dbUser, error: dbError } = await supabase
      .from('users')
      .select('id, organisatie_id, role')
      .eq('auth_user_id', user.id)
      .single();

    if (dbError || !dbUser) {
      console.error('[PaymentCreate] Database user error:', JSON.stringify(dbError));
      return new Response(
        JSON.stringify({ error: { message: 'Unauthorized - User not found in database' } }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 401,
        },
      );
    }

    console.log(
      '[PaymentCreate] Database user found:',
      JSON.stringify({
        id: dbUser.id,
        organisatie_id: dbUser.organisatie_id,
        role: dbUser.role,
      }),
    );

    if (!dbUser.organisatie_id) {
      console.error('[PaymentCreate] User has no organisation_id');
      return new Response(
        JSON.stringify({ error: { message: 'Unauthorized - User has no organisation' } }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 403,
        },
      );
    }

    // =====================================================
    // Step 3: Parse and validate input
    // =====================================================
    console.log('[PaymentCreate] Step 3: Parsing and validating input');
    const body = await req.json();
    console.log('[PaymentCreate] Request body:', JSON.stringify(body));
    const { booking_id, amount, provider, payment_type, description } = body;
    console.log(
      '[PaymentCreate] Extracted values:',
      JSON.stringify({
        booking_id,
        amount,
        provider,
        payment_type,
        description,
      }),
    );

    // Validate required fields
    if (!booking_id || !amount || !provider || !payment_type) {
      console.error(
        '[PaymentCreate] Missing required fields:',
        JSON.stringify({
          has_booking_id: !!booking_id,
          has_amount: !!amount,
          has_provider: !!provider,
          has_payment_type: !!payment_type,
        }),
      );
      return new Response(
        JSON.stringify({
          error: { message: 'Missing required fields: booking_id, amount, provider, payment_type' },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        },
      );
    }

    // Validate provider
    if (provider !== 'cash' && provider !== 'online') {
      console.error('[PaymentCreate] Invalid provider:', provider);
      return new Response(
        JSON.stringify({ error: { message: "Invalid provider. Must be 'cash' or 'online'" } }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        },
      );
    }

    // Validate payment_type
    if (!['deposit', 'remainder', 'other'].includes(payment_type)) {
      console.error('[PaymentCreate] Invalid payment_type:', payment_type);
      return new Response(
        JSON.stringify({
          error: { message: "Invalid payment_type. Must be 'deposit', 'remainder', or 'other'" },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        },
      );
    }

    // Validate amount
    const amountNum = parseFloat(amount);
    console.log('[PaymentCreate] Parsed amount:', amountNum);
    if (isNaN(amountNum) || amountNum <= 0) {
      console.error('[PaymentCreate] Invalid amount:', amount, '->', amountNum);
      return new Response(
        JSON.stringify({ error: { message: 'Invalid amount. Must be a positive number' } }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        },
      );
    }

    // =====================================================
    // Step 4: Verify booking belongs to user's organisation
    // =====================================================
    console.log("[PaymentCreate] Step 4: Verifying booking belongs to user's organisation");
    console.log('[PaymentCreate] Looking up booking:', booking_id);
    const { data: booking, error: bookingError } = await supabase
      .from('bookings')
      .select('id, organisation_id')
      .eq('id', booking_id)
      .single();

    if (bookingError || !booking) {
      console.error('[PaymentCreate] Booking error:', JSON.stringify(bookingError));
      return new Response(JSON.stringify({ error: { message: 'Booking not found' } }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 404,
      });
    }

    console.log(
      '[PaymentCreate] Booking found:',
      JSON.stringify({
        booking_id: booking.id,
        booking_organisation_id: booking.organisation_id,
        user_organisation_id: dbUser.organisatie_id,
      }),
    );

    if (booking.organisation_id !== dbUser.organisatie_id) {
      console.error(
        "[PaymentCreate] Organisation mismatch - booking does not belong to user's organisation",
      );
      return new Response(
        JSON.stringify({
          error: { message: 'Unauthorized - Booking does not belong to your organisation' },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 403,
        },
      );
    }

    // =====================================================
    // Step 5: Prepare RPC parameters based on provider
    // =====================================================
    console.log('[PaymentCreate] Step 5: Preparing RPC parameters');
    let p_stripe_status: string;
    let p_payment_provider: string;

    if (provider === 'cash') {
      p_stripe_status = 'paid';
      p_payment_provider = 'cash';
    } else {
      // provider === "online"
      p_stripe_status = 'pending';
      p_payment_provider = 'link';
    }

    console.log(
      '[PaymentCreate] RPC parameters prepared:',
      JSON.stringify({
        p_stripe_status,
        p_payment_provider,
      }),
    );

    // =====================================================
    // Step 6: Call RPC function to create payment
    // =====================================================
    console.log('[PaymentCreate] Step 6: Calling RPC function');
    const rpcParams = {
      p_booking_id: booking_id,
      p_amount: amountNum,
      p_payment_type: payment_type,
      p_payment_provider: p_payment_provider,
      p_stripe_status: p_stripe_status,
      p_description: description || null,
      p_payment_link: null, // Will be updated after we get the payment ID
    };
    console.log('[PaymentCreate] Calling RPC with params:', JSON.stringify(rpcParams));

    const { data: paymentResult, error: rpcError } = await supabase.rpc(
      'rpc_create_organizer_payment',
      rpcParams,
    );

    console.log('[PaymentCreate] RPC call completed');
    console.log('[PaymentCreate] RPC Result:', JSON.stringify(paymentResult));
    console.log('[PaymentCreate] RPC Result type:', typeof paymentResult);
    console.log('[PaymentCreate] RPC Result is array:', Array.isArray(paymentResult));

    if (rpcError) {
      console.error('[PaymentCreate] RPC Error:', JSON.stringify(rpcError));
      console.error('[PaymentCreate] RPC Error message:', rpcError.message);
      console.error('[PaymentCreate] RPC Error code:', rpcError.code);
      console.error('[PaymentCreate] RPC Error details:', rpcError.details);
      console.error('[PaymentCreate] RPC Error hint:', rpcError.hint);
      return new Response(
        JSON.stringify({
          error: {
            message: rpcError.message || 'Failed to create payment',
            details: rpcError.details || rpcError.hint || rpcError.code || 'No additional details',
            code: rpcError.code,
          },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      );
    }

    // =====================================================
    // Step 7: Extract payment ID from RPC result (handle RETURNS TABLE)
    // =====================================================
    // The RPC function returns RETURNS TABLE, so Supabase client gives us an array
    // Format: [{ payment_id: "...", status: "..." }]
    console.log('[PaymentCreate] Step 7: Extracting payment ID from result');

    if (!paymentResult) {
      console.error('[PaymentCreate] RPC returned null/undefined');
      return new Response(
        JSON.stringify({ error: { message: 'Payment creation failed - No result returned' } }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      );
    }

    // Handle array return from RETURNS TABLE
    const paymentRecord = Array.isArray(paymentResult) ? paymentResult[0] : paymentResult;

    if (!paymentRecord) {
      console.error('[PaymentCreate] No payment record in result');
      console.error('[PaymentCreate] Full paymentResult:', JSON.stringify(paymentResult));
      return new Response(
        JSON.stringify({
          error: { message: 'Payment creation failed - No payment record returned' },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      );
    }

    const paymentId = paymentRecord.payment_id || paymentRecord.id;
    console.log('[PaymentCreate] Extracted paymentId:', paymentId);
    console.log('[PaymentCreate] paymentRecord:', JSON.stringify(paymentRecord));

    if (!paymentId) {
      console.error('[PaymentCreate] No payment ID found in record');
      console.error('[PaymentCreate] Full paymentRecord:', JSON.stringify(paymentRecord));
      return new Response(
        JSON.stringify({ error: { message: 'Payment creation failed - No payment ID returned' } }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      );
    }

    console.log('[PaymentCreate] Payment ID successfully extracted:', paymentId);

    // =====================================================
    // Step 8: Generate and save payment link if online payment
    // =====================================================
    let paymentLink: string | null = null;
    if (provider === 'online') {
      console.log('[PaymentCreate] Step 8: Generating payment link');

      // Get base URL from origin header or environment variables
      const origin = req.headers.get('origin');
      const baseUrl =
        origin ||
        Deno.env.get('PUBLIC_BOOKING_BASE_URL') ||
        Deno.env.get('NEXT_PUBLIC_APP_URL') ||
        'https://rihlaah.nl';

      console.log('[PaymentCreate] Origin header:', origin);
      console.log('[PaymentCreate] Base URL:', baseUrl);

      paymentLink = `${baseUrl}/pay/${paymentId}`;
      console.log('[PaymentCreate] Payment link created:', paymentLink);

      // Update the payment record with the link
      const { error: updateError } = await supabase
        .from('booking_payments')
        .update({ payment_link: paymentLink })
        .eq('id', paymentId);

      if (updateError) {
        console.error('[PaymentCreate] Error updating payment link:', updateError);
        // Non-critical, continue with response
      } else {
        console.log('[PaymentCreate] Payment link saved to database');
      }
    }

    // =====================================================
    // Step 9: Check and update booking payment status (for cash payments)
    // =====================================================
    if (provider === 'cash') {
      console.log('[PaymentCreate] Step 9: Checking and updating booking payment status');
      const { data: statusCheckResult, error: statusCheckError } = await supabase.rpc(
        'rpc_check_and_update_booking_payment_status',
        { p_booking_id: booking_id },
      );

      if (statusCheckError) {
        console.error('[PaymentCreate] Error checking payment status:', statusCheckError);
        // Non-critical error - payment was created successfully, so continue
      } else if (statusCheckResult && statusCheckResult.length > 0) {
        const statusCheck = statusCheckResult[0];
        console.log('[PaymentCreate] Payment status check result:', JSON.stringify(statusCheck));
        if (statusCheck.updated) {
          console.log(
            `[PaymentCreate] Booking payment_status updated from '${statusCheck.old_payment_status}' to '${statusCheck.new_payment_status}'`,
          );
        }
      }
    }

    // =====================================================
    // Step 10: Send payment receipt email (for cash payments)
    // =====================================================
    if (provider === 'cash') {
      console.log('[PaymentCreate] Step 10: Sending payment receipt email for cash payment');
      try {
        const siteUrl = Deno.env.get("SITE_URL") || Deno.env.get("NEXT_PUBLIC_SITE_URL") || "http://localhost:3000";
        const adminSecret = Deno.env.get("ADMIN_SECRET");
        if (!adminSecret) {
          console.error("[PaymentCreate] ADMIN_SECRET not configured — skipping payment receipt email");
        } else {
          const apiUrl = `${siteUrl}/api/internal/send-payment-receipt`;

          console.log("[PaymentCreate] Calling payment receipt API:", apiUrl);

          const emailResponse = await fetch(apiUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-admin-secret': adminSecret,
            },
            body: JSON.stringify({
              bookingId: booking_id,
              paymentAmount: amountNum,
              paymentMethod: provider,
              organisationId: booking.organisation_id,
            }),
          });

        if (!emailResponse.ok) {
          const errorText = await emailResponse.text();
          console.error(`[PaymentCreate] Payment receipt email API returned error: ${emailResponse.status} - ${errorText}`);
          // Non-critical: payment was created successfully, continue with response
        } else {
          console.log("[PaymentCreate] Payment receipt email sent successfully");
        }
      } catch (emailError: any) {
        console.error(`[PaymentCreate] Error calling payment receipt email API:`, emailError);
        // Non-critical: payment was created successfully, continue with response
      }
    }

    // =====================================================
    // Step 11: Build response based on provider
    // =====================================================
    console.log('[PaymentCreate] Step 11: Building response');
    if (provider === 'cash') {
      console.log('[PaymentCreate] Returning cash payment response');
      return new Response(
        JSON.stringify({
          success: true,
          method: 'cash',
          payment_id: paymentId,
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        },
      );
    } else {
      // provider === "online"
      console.log('[PaymentCreate] Returning online payment response');
      return new Response(
        JSON.stringify({
          success: true,
          method: 'link',
          payment_id: paymentId,
          payment_link: paymentLink,
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        },
      );
    }
  } catch (error: any) {
    console.error('[PaymentCreate] Unexpected error:', error);
    console.error('[PaymentCreate] Error message:', error?.message);
    console.error('[PaymentCreate] Error stack:', error?.stack);
    console.error('[PaymentCreate] Error name:', error?.name);
    console.error(
      '[PaymentCreate] Full error object:',
      JSON.stringify(error, Object.getOwnPropertyNames(error)),
    );
    return new Response(
      JSON.stringify({
        error: {
          message: error.message || 'An unexpected error occurred',
        },
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    );
  }
});
