import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { sendActivationEmail } from '@/lib/email'

// Initialize Supabase admin client (service role for admin operations)
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
)

/**
 * Helper function to find or create auth user by email
 * Returns the auth_user_id
 */
async function findOrCreateAuthUser(email: string): Promise<string> {
  // First, try to find existing user by email
  let page = 0
  const perPage = 1000

  while (true) {
    const { data: existingUsers, error: listError } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage,
    })

    if (listError) {
      console.error('[process-completion] Error listing users:', listError)
      // If listing fails, we'll try to create and handle the error
      break
    }

    // Check if email already exists in this page
    const existingUser = existingUsers.users.find((user) => user.email === email)
    if (existingUser) {
      console.log('[process-completion] Found existing auth user:', existingUser.id)
      return existingUser.id
    }

    // If we got fewer users than perPage, we've reached the end
    if (existingUsers.users.length < perPage) {
      break
    }

    page++
  }

  // User doesn't exist, create new one
  // Generate a random password (user will need to reset it later)
  const randomPassword = `Temp${Math.random().toString(36).slice(-12)}!`

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password: randomPassword,
    email_confirm: true, // Auto-confirm email (no invite needed)
  })

  if (error) {
    console.error('[process-completion] Error creating auth user:', error)

    // If user already exists error, try to find the user again
    if (
      error.message.includes('already exists') ||
      error.message.includes('already registered') ||
      error.message.includes('User already registered')
    ) {
      console.log('[process-completion] User creation failed because user already exists, looking up user...')

      // Try to find the user by email (with pagination)
      page = 0
      while (true) {
        const { data: searchUsers, error: searchError } = await supabaseAdmin.auth.admin.listUsers({
          page,
          perPage,
        })

        if (searchError) {
          console.error('[process-completion] Error searching for existing user:', searchError)
          throw new Error(`Failed to find or create auth user: ${error.message}`)
        }

        const foundUser = searchUsers.users.find((user) => user.email === email)
        if (foundUser) {
          console.log('[process-completion] Found existing user after retry:', foundUser.id)
          return foundUser.id
        }

        if (searchUsers.users.length < perPage) {
          break
        }

        page++
      }
    }

    throw new Error(`Failed to create auth user: ${error.message}`)
  }

  if (!data.user?.id) {
    throw new Error('No user ID returned from auth user creation')
  }

  console.log('[process-completion] Auth user created successfully:', data.user.id)
  return data.user.id
}

export async function POST(request: NextRequest) {
  try {
    // Step 1: Setup & Validatie
    const body = await request.json()
    const { token, pilgrims } = body

    if (!token) {
      return NextResponse.json({ error: 'Token is required' }, { status: 400 })
    }

    if (!pilgrims || !Array.isArray(pilgrims) || pilgrims.length === 0) {
      return NextResponse.json({ error: 'Pilgrims array is required and must not be empty' }, { status: 400 })
    }

    console.log('[process-completion] Processing completion for token:', token, 'with', pilgrims.length, 'pilgrims')

    // Step 2: Haal Context op (Organisatie ID)
    const { data: tokenData, error: tokenError } = await supabaseAdmin
      .from('booking_completion_tokens')
      .select(
        `
        booking_id,
        expires_at,
        used_at,
        bookings!inner(
          organisation_id,
          version
        )
      `
      )
      .eq('token', token)
      .single()

    if (tokenError || !tokenData) {
      console.error('[process-completion] Token not found or invalid:', tokenError)
      return NextResponse.json(
        { error: 'Invalid or expired token' },
        { status: 400 }
      )
    }

    // Check if token is already used
    if (tokenData.used_at) {
      return NextResponse.json({ error: 'Token has already been used' }, { status: 400 })
    }

    // Check if token is expired
    if (new Date(tokenData.expires_at) < new Date()) {
      return NextResponse.json({ error: 'Token has expired' }, { status: 400 })
    }

    const organisationId = (tokenData.bookings as any)?.organisation_id
    const bookingVersion = (tokenData.bookings as any)?.version

    if (!organisationId) {
      console.error('[process-completion] No organisation_id found for booking')
      return NextResponse.json({ error: 'Booking organisation not found' }, { status: 500 })
    }

    console.log('[process-completion] Found organisation_id:', organisationId)

    // Step 3: User Creation Loop (Enrichment)
    const enrichedPilgrims = await Promise.all(
      pilgrims.map(async (pilgrim: any) => {
        const enrichedPilgrim = { ...pilgrim }

        // Check if pilgrim has email
        const email = pilgrim.email?.trim() || null

        if (email) {
          try {
            // Step 3a: Auth User - Find or create
            const authUserId = await findOrCreateAuthUser(email)
            enrichedPilgrim.auth_user_id = authUserId

            // Step 3b: Public User - Upsert
            // First, check if user already exists for this organisation and email
            const { data: existingUser, error: findError } = await supabaseAdmin
              .from('users')
              .select('id, auth_user_id')
              .eq('organisatie_id', organisationId)
              .eq('email', email)
              .maybeSingle()

            if (findError && findError.code !== 'PGRST116') {
              // PGRST116 is "not found" which is fine
              console.error('[process-completion] Error finding existing user:', findError)
              throw new Error(`Failed to check existing user: ${findError.message}`)
            }

            if (existingUser) {
              // User exists - update auth_user_id if different
              console.log('[process-completion] Found existing public user:', existingUser.id)
              if (existingUser.auth_user_id !== authUserId) {
                const { error: updateError } = await supabaseAdmin
                  .from('users')
                  .update({ auth_user_id: authUserId })
                  .eq('id', existingUser.id)

                if (updateError) {
                  console.error('[process-completion] Error updating auth_user_id:', updateError)
                  throw new Error(`Failed to update auth_user_id: ${updateError.message}`)
                }
              }
            } else {
              // User doesn't exist - create new one
              // Check if auth_user_id is already used by another user (globally unique constraint)
              const { data: existingAuthUser, error: authUserCheckError } = await supabaseAdmin
                .from('users')
                .select('id, organisatie_id, email')
                .eq('auth_user_id', authUserId)
                .maybeSingle()

              if (authUserCheckError && authUserCheckError.code !== 'PGRST116') {
                console.error('[process-completion] Error checking auth_user_id:', authUserCheckError)
                throw new Error(`Failed to check auth_user_id: ${authUserCheckError.message}`)
              }

              if (existingAuthUser) {
                // Auth user ID is already used by another user
                // This shouldn't happen in normal flow, but handle it gracefully
                console.warn(
                  '[process-completion] Auth user ID already used by another user:',
                  existingAuthUser.id,
                  'for organisation:',
                  existingAuthUser.organisatie_id
                )
                // We'll still proceed - the RPC will handle the pilgrim creation
                // But we can't create a public.users record due to unique constraint
              } else {
                // Create new user record
                const { data: newUser, error: insertError } = await supabaseAdmin
                  .from('users')
                  .insert({
                    auth_user_id: authUserId,
                    organisatie_id: organisationId,
                    email: email,
                    voornaam: pilgrim.first_name?.trim() || null,
                    achternaam: pilgrim.last_name?.trim() || null,
                    role: ['pilgrim'],
                    status: 'actief',
                  })
                  .select()
                  .single()

                if (insertError) {
                  console.error('[process-completion] Error creating public user:', insertError)
                  // Check if it's a unique constraint violation
                  if (
                    insertError.code === '23505' ||
                    insertError.message.includes('unique_user_email_per_org') ||
                    insertError.message.includes('duplicate key')
                  ) {
                    // Race condition - user was created between our check and insert
                    // Try to find it again
                    const { data: raceConditionUser } = await supabaseAdmin
                      .from('users')
                      .select('id, auth_user_id')
                      .eq('organisatie_id', organisationId)
                      .eq('email', email)
                      .maybeSingle()

                    if (!raceConditionUser) {
                      throw new Error(`Failed to create public user: ${insertError.message}`)
                    }
                    console.log('[process-completion] Found user after race condition:', raceConditionUser.id)
                  } else {
                    throw new Error(`Failed to create public user: ${insertError.message}`)
                  }
                } else {
                  console.log('[process-completion] Public user created successfully:', newUser?.id)
                }
              }
            }
          } catch (authError: any) {
            console.error('[process-completion] Error in user creation for email:', email, authError)
            // Fail hard - we can't proceed without proper user accounts
            throw new Error(`Failed to create user account for ${email}: ${authError.message}`)
          }
        } else {
          // No email - set auth_user_id to null and email to null explicitly
          enrichedPilgrim.auth_user_id = null
          enrichedPilgrim.email = null
          console.log('[process-completion] Pilgrim has no email, skipping user creation')
        }

        // Ensure medical_conditions is properly formatted (array to JSON string)
        if (pilgrim.medical_conditions && Array.isArray(pilgrim.medical_conditions)) {
          // Keep as array - SQL will convert to JSON string
          enrichedPilgrim.medical_conditions = pilgrim.medical_conditions
        } else if (pilgrim.medical_conditions) {
          // If it's already a string, keep it
          enrichedPilgrim.medical_conditions = pilgrim.medical_conditions
        } else {
          enrichedPilgrim.medical_conditions = null
        }

        // Ensure wheelchair_usage is boolean
        enrichedPilgrim.wheelchair_usage = Boolean(pilgrim.wheelchair_usage || false)

        return enrichedPilgrim
      })
    )

    console.log('[process-completion] Enriched pilgrims:', enrichedPilgrims.length)

    // Step 4: Database Opslag (RPC Call)
    const { data: rpcResult, error: rpcError } = await supabaseAdmin.rpc('rpc_complete_booking_with_pilgrims', {
      p_token: token,
      p_pilgrims_data: enrichedPilgrims,
      p_expected_version: bookingVersion || null,
    })

    if (rpcError) {
      console.error('[process-completion] RPC error:', rpcError)

      // Handle specific error cases
      if (rpcError.message?.includes('Token')) {
        return NextResponse.json({ error: rpcError.message }, { status: 400 })
      }

      if (rpcError.message?.includes('Version mismatch')) {
        return NextResponse.json(
          { error: 'Booking was modified concurrently. Please refresh and try again.' },
          { status: 409 }
        )
      }

      if (rpcError.message?.includes('BOOKING_PILGRIM_COUNT_MISMATCH')) {
        return NextResponse.json(
          {
            error: 'Number of provided pilgrims does not match the booking. Please provide data for all pilgrims.',
          },
          { status: 400 }
        )
      }

      if (rpcError.message?.includes('ROOM_TYPE_BOOKED_MISMATCH')) {
        return NextResponse.json(
          { error: 'Room type mismatch detected. Please contact support.' },
          { status: 400 }
        )
      }

      return NextResponse.json(
        { error: `Failed to complete booking: ${rpcError.message || 'Unknown error'}` },
        { status: 500 }
      )
    }

    if (!rpcResult || rpcResult.length === 0) {
      return NextResponse.json({ error: 'No result returned from completion RPC' }, { status: 500 })
    }

    const result = rpcResult[0]

    // Step 5: Silent Onboarding & Just-in-Time Activatie voor Hoofdboeker
    try {
      // Haal booking data op met trip informatie
      const { data: bookingData, error: bookingDataError } = await supabaseAdmin
        .from('bookings')
        .select(`
          id,
          trip_id,
          trip:trips!left(
            id,
            reisnaam,
            startdatum,
            einddatum
          ),
          booking_pilgrims!inner(
            id,
            type,
            first_name,
            last_name,
            email,
            pilgrim_id
          )
        `)
        .eq('id', result.booking_id)
        .single()

      if (bookingDataError) {
        console.error('[process-completion] Error fetching booking data for activation:', bookingDataError)
        // Non-critical error, continue with response
      } else if (bookingData) {
        // Vind de hoofdboeker
        const mainBooker = (bookingData.booking_pilgrims as any[])?.find(
          (p: any) => p.type === 'main'
        )

        if (mainBooker && mainBooker.email && mainBooker.pilgrim_id) {
          console.log('[process-completion] Processing activation for main booker:', mainBooker.email)

          // Haal pilgrim record op om auth_user_id te vinden
          const { data: pilgrimRecord, error: pilgrimError } = await supabaseAdmin
            .from('pilgrims')
            .select('auth_user_id')
            .eq('id', mainBooker.pilgrim_id)
            .single()

          if (pilgrimError || !pilgrimRecord?.auth_user_id) {
            console.warn('[process-completion] No auth_user_id found for main booker, skipping activation')
          } else {
            // Haal user record op
            const { data: userRecord, error: userError } = await supabaseAdmin
              .from('users')
              .select('id, status')
              .eq('auth_user_id', pilgrimRecord.auth_user_id)
              .eq('organisatie_id', organisationId)
              .single()

            if (userError || !userRecord) {
              console.warn('[process-completion] No user record found for main booker, skipping activation')
            } else {
              // Bepaal status op basis van trip window
              const { error: statusUpdateError } = await supabaseAdmin.rpc(
                'update_pilgrim_status_for_user',
                {
                  p_user_id: userRecord.id,
                  p_organisatie_id: organisationId,
                }
              )

              if (statusUpdateError) {
                console.error('[process-completion] Error updating user status:', statusUpdateError)
              } else {
                // Haal status opnieuw op na update
                const { data: updatedUser, error: refreshError } = await supabaseAdmin
                  .from('users')
                  .select('status')
                  .eq('id', userRecord.id)
                  .single()

                if (!refreshError && updatedUser) {
                  // Conditionele Mail: Alleen als status 'actief' is
                  if (updatedUser.status === 'actief') {
                    console.log('[process-completion] User is active, sending activation email')

                    // Genereer magic link voor password reset
                    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 
                      process.env.NEXT_PUBLIC_SUPABASE_URL?.replace('/supabase', '') || 
                      'https://rihlaah.com'
                    
                    const redirectUrl = `${siteUrl}/auth/update-password`

                    const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
                      type: 'recovery',
                      email: mainBooker.email,
                      options: {
                        redirectTo: redirectUrl,
                      },
                    })

                    if (linkError || !linkData?.properties?.action_link) {
                      console.error('[process-completion] Error generating activation link:', linkError)
                    } else {
                      // Haal organisatie data op voor email
                      const { data: organisationData, error: orgError } = await supabaseAdmin
                        .from('organisaties')
                        .select('bedrijfsnaam, email, telefoon')
                        .eq('id', organisationId)
                        .single()

                      if (orgError) {
                        console.error('[process-completion] Error fetching organisation data:', orgError)
                      } else {
                        // Stuur activatie email
                        const emailResult = await sendActivationEmail({
                          to: mainBooker.email,
                          firstName: mainBooker.first_name || 'Beste klant',
                          tripName: (bookingData.trip as any)?.reisnaam || 'uw reis',
                          activationLink: linkData.properties.action_link,
                          organisation: {
                            name: organisationData?.bedrijfsnaam || 'Reisorganisatie',
                            email: organisationData?.email || 'info@rihlaah.com',
                            phone: organisationData?.telefoon || undefined,
                          },
                        })

                        if (emailResult.success) {
                          console.log('[process-completion] Activation email sent successfully to', mainBooker.email)
                        } else {
                          console.error('[process-completion] Failed to send activation email:', emailResult.error)
                        }
                      }
                    }
                  } else {
                    console.log('[process-completion] User status is inactive, skipping activation email (cronjob will handle later)')
                  }
                }
              }
            }
          }
        } else {
          console.log('[process-completion] No main booker with email found, skipping activation')
        }
      }
    } catch (activationError: any) {
      // Non-critical error - log but don't fail the request
      console.error('[process-completion] Error in activation flow (non-critical):', activationError)
    }

    // Step 6: Response Handling
    return NextResponse.json(
      {
        ok: true,
        message: 'Booking completed successfully',
        booking_id: result.booking_id,
        booking_number: result.booking_number,
        pilgrims_processed: result.pilgrims_processed,
        version: result.version,
      },
      { status: 200 }
    )
  } catch (error: any) {
    console.error('[process-completion] Unexpected error:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}

