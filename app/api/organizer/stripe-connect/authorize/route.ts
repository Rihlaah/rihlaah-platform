import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import Stripe from 'stripe'
import { apiError, API_ERRORS } from '@/lib/api-error'

export async function POST(req: NextRequest) {
  try {
    // Validate environment variables first
    if (!process.env.STRIPE_SECRET_KEY) {
      console.error('[stripe-connect/authorize] STRIPE_SECRET_KEY is not set')
      return NextResponse.json(
        { error: 'Stripe configuration error - STRIPE_SECRET_KEY missing' },
        { status: 500 }
      )
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      console.error('[stripe-connect/authorize] Supabase environment variables missing')
      return NextResponse.json(
        { error: 'Database configuration error' },
        { status: 500 }
      )
    }

    // Create admin client for database operations
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    )

    // Initialize Stripe client
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      apiVersion: '2025-11-17.clover',
    })

    // Parse request body
    const body = await req.json()
    const { code, state } = body

    if (!code) {
      return NextResponse.json(
        { error: 'Missing required parameter: code' },
        { status: 400 }
      )
    }

    // Exchange authorization code for access token
    const tokenResponse = await stripe.oauth.token({
      grant_type: 'authorization_code',
      code: code,
    })

    if (!tokenResponse.stripe_user_id) {
      return NextResponse.json(
        { error: 'Failed to retrieve Stripe account ID from OAuth response' },
        { status: 500 }
      )
    }

    const connectedAccountId = tokenResponse.stripe_user_id

    // Get organisation_id from state parameter (if provided) or from the Stripe account metadata
    let organisationId: string | null = null

    if (state) {
      // State parameter should contain organisation_id for security
      organisationId = state
    } else {
      // Fallback: try to get from Stripe account metadata
      try {
        const account = await stripe.accounts.retrieve(connectedAccountId)
        organisationId = account.metadata?.organisation_id || null
      } catch (error) {
        console.error('[stripe-connect/authorize] Error retrieving account:', error)
      }
    }

    if (!organisationId) {
      return NextResponse.json(
        { error: 'Could not determine organisation_id. Please provide state parameter.' },
        { status: 400 }
      )
    }

    // Verify organisation exists
    const { data: organisation, error: orgError } = await supabaseAdmin
      .from('organisaties')
      .select('id')
      .eq('id', organisationId)
      .single()

    if (orgError || !organisation) {
      return apiError(API_ERRORS.NOT_FOUND, 404, orgError, 'stripe-connect-authorize')
    }

    // Atomically update the organisation with the Stripe account ID
    const { error: updateError } = await supabaseAdmin
      .from('organisaties')
      .update({ stripe_account_id: connectedAccountId })
      .eq('id', organisationId)

    if (updateError) {
      return apiError(API_ERRORS.INTERNAL, 500, updateError, 'stripe-connect-authorize')
    }

    return NextResponse.json({
      success: true,
      message: 'Stripe account successfully connected',
      stripe_account_id: connectedAccountId,
    })
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'stripe-connect-authorize')
  }
}

