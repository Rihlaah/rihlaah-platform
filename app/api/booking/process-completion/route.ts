import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { getOrganizationBranding } from '@/lib/actions/branding';
import { sendBrandedActivationEmail } from '@/lib/email';

import type { NextRequest} from 'next/server';

// Initialize Supabase admin client (service role for admin operations)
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
 * Helper function to migrate draft documents to final location
 * Moves documents from drafts/ folder to final location and creates pilgrim_documents records
 */
async function migrateDraftDocuments(supabaseAdmin: any, bookingId: string) {
  console.log('[migrateDraftDocuments] Starting migration for booking:', bookingId);

  // Step 1: Get all booking_pilgrims with draft documents
  const { data: bookingPilgrims, error: pilgrimsError } = await supabaseAdmin
    .from('booking_pilgrims')
    .select('id, pilgrim_id, paspoort_document_url')
    .eq('booking_id', bookingId)
    .not('paspoort_document_url', 'is', null);

  if (pilgrimsError) {
    console.error('[migrateDraftDocuments] Error fetching booking_pilgrims:', pilgrimsError);
    throw new Error(`Failed to fetch booking_pilgrims: ${pilgrimsError.message}`);
  }

  if (!bookingPilgrims || bookingPilgrims.length === 0) {
    console.log('[migrateDraftDocuments] No draft documents found for booking');
    return;
  }

  // Step 2: Process each pilgrim with a draft document
  for (const bookingPilgrim of bookingPilgrims) {
    if (!bookingPilgrim.paspoort_document_url || !bookingPilgrim.pilgrim_id) {
      continue; // Skip if no document URL or pilgrim_id
    }

    try {
      const draftUrl = bookingPilgrim.paspoort_document_url;

      // Extract file path from URL
      // URL format: https://[project].supabase.co/storage/v1/object/public/pilgrim-documents/drafts/[booking_pilgrim_id]/[filename]
      const urlParts = draftUrl.split('/pilgrim-documents/');
      if (urlParts.length < 2) {
        console.warn('[migrateDraftDocuments] Invalid draft URL format:', draftUrl);
        continue;
      }

      const draftPath = urlParts[1]; // e.g., "drafts/[booking_pilgrim_id]/[filename]"

      // Verify it's a draft path
      if (!draftPath.startsWith('drafts/')) {
        console.log('[migrateDraftDocuments] Document is not a draft, skipping:', draftPath);
        continue;
      }

      // Step 3: Download the draft file
      const { data: fileData, error: downloadError } = await supabaseAdmin.storage
        .from('pilgrim-documents')
        .download(draftPath);

      if (downloadError || !fileData) {
        console.error('[migrateDraftDocuments] Error downloading draft file:', downloadError);
        continue;
      }

      // Step 4: Generate new filename for final location
      const fileName = draftPath.split('/').pop() || `passport_${Date.now()}.pdf`;
      const finalPath = `${bookingPilgrim.pilgrim_id}_${Date.now()}_${fileName}`;

      // Step 5: Upload to final location
      const arrayBuffer = await fileData.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
        .from('pilgrim-documents')
        .upload(finalPath, buffer, {
          contentType: fileData.type || 'application/pdf',
          upsert: false,
        });

      if (uploadError) {
        console.error('[migrateDraftDocuments] Error uploading to final location:', uploadError);
        continue;
      }

      // Step 6: Get public URL for final location
      const { data: urlData } = supabaseAdmin.storage
        .from('pilgrim-documents')
        .getPublicUrl(finalPath);

      const finalUrl = urlData.publicUrl;

      // Step 7: Create pilgrim_documents record
      const { data: documentRecord, error: insertError } = await supabaseAdmin
        .from('pilgrim_documents')
        .insert({
          pilgrim_id: bookingPilgrim.pilgrim_id,
          document_name: fileName,
          document_url: finalUrl,
          document_type: 'passport',
          upload_date: new Date().toISOString(),
        })
        .select()
        .single();

      if (insertError) {
        console.error(
          '[migrateDraftDocuments] Error creating pilgrim_documents record:',
          insertError,
        );
        // Clean up uploaded file
        await supabaseAdmin.storage.from('pilgrim-documents').remove([finalPath]);
        continue;
      }

      console.log(
        '[migrateDraftDocuments] Successfully migrated document for pilgrim:',
        bookingPilgrim.pilgrim_id,
      );

      // Step 8: Delete draft file
      const { error: deleteError } = await supabaseAdmin.storage
        .from('pilgrim-documents')
        .remove([draftPath]);

      if (deleteError) {
        console.warn(
          '[migrateDraftDocuments] Error deleting draft file (non-critical):',
          deleteError,
        );
        // Non-critical error, continue
      }

      // Step 9: Clear paspoort_document_url from booking_pilgrims
      const { error: updateError } = await supabaseAdmin
        .from('booking_pilgrims')
        .update({ paspoort_document_url: null })
        .eq('id', bookingPilgrim.id);

      if (updateError) {
        console.warn(
          '[migrateDraftDocuments] Error clearing paspoort_document_url (non-critical):',
          updateError,
        );
        // Non-critical error, continue
      }
    } catch (error: any) {
      console.error(
        `[migrateDraftDocuments] Error processing document for booking_pilgrim ${bookingPilgrim.id}:`,
        error,
      );
      // Continue with next pilgrim
    }
  }

  console.log('[migrateDraftDocuments] Migration completed for booking:', bookingId);
}

/**
 * Helper function to find or create auth user by email
 * Returns the auth_user_id
 */
async function findOrCreateAuthUser(email: string): Promise<string> {
  // First, try to find existing user by email
  let page = 0;
  const perPage = 1000;

  while (true) {
    const { data: existingUsers, error: listError } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage,
    });

    if (listError) {
      console.error('[process-completion] Error listing users:', listError);
      // If listing fails, we'll try to create and handle the error
      break;
    }

    // Check if email already exists in this page
    const existingUser = existingUsers.users.find((user) => user.email === email);
    if (existingUser) {
      console.log('[process-completion] Found existing auth user:', existingUser.id);
      return existingUser.id;
    }

    // If we got fewer users than perPage, we've reached the end
    if (existingUsers.users.length < perPage) {
      break;
    }

    page++;
  }

  // User doesn't exist, create new one
  // Generate a random password (user will need to reset it later)
  const randomPassword = `Temp${Math.random().toString(36).slice(-12)}!`;

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password: randomPassword,
    email_confirm: true, // Auto-confirm email (no invite needed)
  });

  if (error) {
    console.error('[process-completion] Error creating auth user:', error);

    // If user already exists error, try to find the user again
    if (
      error.message.includes('already exists') ||
      error.message.includes('already registered') ||
      error.message.includes('User already registered')
    ) {
      console.log(
        '[process-completion] User creation failed because user already exists, looking up user...',
      );

      // Try to find the user by email (with pagination)
      page = 0;
      while (true) {
        const { data: searchUsers, error: searchError } = await supabaseAdmin.auth.admin.listUsers({
          page,
          perPage,
        });

        if (searchError) {
          console.error('[process-completion] Error searching for existing user:', searchError);
          throw new Error(`Failed to find or create auth user: ${error.message}`);
        }

        const foundUser = searchUsers.users.find((user) => user.email === email);
        if (foundUser) {
          console.log('[process-completion] Found existing user after retry:', foundUser.id);
          return foundUser.id;
        }

        if (searchUsers.users.length < perPage) {
          break;
        }

        page++;
      }
    }

    throw new Error(`Failed to create auth user: ${error.message}`);
  }

  if (!data.user?.id) {
    throw new Error('No user ID returned from auth user creation');
  }

  console.log('[process-completion] Auth user created successfully:', data.user.id);
  return data.user.id;
}

export async function POST(request: NextRequest) {
  try {
    // Step 1: Setup & Validatie
    const body = await request.json();
    const { token, pilgrims } = body;

    if (!token) {
      return NextResponse.json({ error: 'Token is required' }, { status: 400 });
    }

    if (!pilgrims || !Array.isArray(pilgrims) || pilgrims.length === 0) {
      return NextResponse.json(
        { error: 'Pilgrims array is required and must not be empty' },
        { status: 400 },
      );
    }

    console.log(
      '[process-completion] Processing completion for token:',
      token,
      'with',
      pilgrims.length,
      'pilgrims',
    );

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
          version,
          trip_id
        )
      `,
      )
      .eq('token', token)
      .single();

    if (tokenError || !tokenData) {
      console.error('[process-completion] Token not found or invalid:', tokenError);
      return NextResponse.json({ error: 'Invalid or expired token' }, { status: 400 });
    }

    // Check if token is already used
    if (tokenData.used_at) {
      return NextResponse.json({ error: 'Token has already been used' }, { status: 400 });
    }

    // Check if token is expired
    if (new Date(tokenData.expires_at) < new Date()) {
      return NextResponse.json({ error: 'Token has expired' }, { status: 400 });
    }

    const organisationId = (tokenData.bookings as any)?.organisation_id;
    const bookingVersion = (tokenData.bookings as any)?.version;
    const tripId = (tokenData.bookings as any)?.trip_id;

    if (!organisationId) {
      console.error('[process-completion] No organisation_id found for booking');
      return NextResponse.json({ error: 'Booking organisation not found' }, { status: 500 });
    }

    console.log('[process-completion] Found organisation_id:', organisationId);

    // Step 3: User Creation Loop (Enrichment)
    const enrichedPilgrims = await Promise.all(
      pilgrims.map(async (pilgrim: any) => {
        const enrichedPilgrim = { ...pilgrim };

        // Check if pilgrim has email
        const email = pilgrim.email?.trim() || null;

        if (email) {
          try {
            // Step 3a: Auth User - Find or create
            const authUserId = await findOrCreateAuthUser(email);
            enrichedPilgrim.auth_user_id = authUserId;

            // Step 3b: Public User - Upsert
            // First, check if user already exists for this organisation and email
            const { data: existingUser, error: findError } = await supabaseAdmin
              .from('users')
              .select('id, auth_user_id')
              .eq('organisatie_id', organisationId)
              .eq('email', email)
              .maybeSingle();

            if (findError && findError.code !== 'PGRST116') {
              // PGRST116 is "not found" which is fine
              console.error('[process-completion] Error finding existing user:', findError);
              throw new Error(`Failed to check existing user: ${findError.message}`);
            }

            if (existingUser) {
              // User exists - update auth_user_id if different
              console.log('[process-completion] Found existing public user:', existingUser.id);
              if (existingUser.auth_user_id !== authUserId) {
                const { error: updateError } = await supabaseAdmin
                  .from('users')
                  .update({ auth_user_id: authUserId })
                  .eq('id', existingUser.id);

                if (updateError) {
                  console.error('[process-completion] Error updating auth_user_id:', updateError);
                  throw new Error(`Failed to update auth_user_id: ${updateError.message}`);
                }
              }
            } else {
              // User doesn't exist - create new one
              // Check if auth_user_id is already used by another user (globally unique constraint)
              const { data: existingAuthUser, error: authUserCheckError } = await supabaseAdmin
                .from('users')
                .select('id, organisatie_id, email')
                .eq('auth_user_id', authUserId)
                .maybeSingle();

              if (authUserCheckError && authUserCheckError.code !== 'PGRST116') {
                console.error(
                  '[process-completion] Error checking auth_user_id:',
                  authUserCheckError,
                );
                throw new Error(`Failed to check auth_user_id: ${authUserCheckError.message}`);
              }

              if (existingAuthUser) {
                // Auth user ID is already used by another user
                // This shouldn't happen in normal flow, but handle it gracefully
                console.warn(
                  '[process-completion] Auth user ID already used by another user:',
                  existingAuthUser.id,
                  'for organisation:',
                  existingAuthUser.organisatie_id,
                );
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
                  .single();

                if (insertError) {
                  console.error('[process-completion] Error creating public user:', insertError);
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
                      .maybeSingle();

                    if (!raceConditionUser) {
                      throw new Error(`Failed to create public user: ${insertError.message}`);
                    }
                    console.log(
                      '[process-completion] Found user after race condition:',
                      raceConditionUser.id,
                    );
                  } else {
                    throw new Error(`Failed to create public user: ${insertError.message}`);
                  }
                } else {
                  console.log(
                    '[process-completion] Public user created successfully:',
                    newUser?.id,
                  );
                }
              }
            }
          } catch (authError: any) {
            console.error(
              '[process-completion] Error in user creation for email:',
              email,
              authError,
            );
            // Fail hard - we can't proceed without proper user accounts
            throw new Error(`Failed to create user account for ${email}: ${authError.message}`);
          }
        } else {
          // No email - set auth_user_id to null and email to null explicitly
          enrichedPilgrim.auth_user_id = null;
          enrichedPilgrim.email = null;
          console.log('[process-completion] Pilgrim has no email, skipping user creation');
        }

        // Ensure medical_conditions is properly formatted (array to JSON string)
        if (pilgrim.medical_conditions && Array.isArray(pilgrim.medical_conditions)) {
          // Keep as array - SQL will convert to JSON string
          enrichedPilgrim.medical_conditions = pilgrim.medical_conditions;
        } else if (pilgrim.medical_conditions) {
          // If it's already a string, keep it
          enrichedPilgrim.medical_conditions = pilgrim.medical_conditions;
        } else {
          enrichedPilgrim.medical_conditions = null;
        }

        // Ensure wheelchair_usage is boolean
        enrichedPilgrim.wheelchair_usage = Boolean(pilgrim.wheelchair_usage || false);

        return enrichedPilgrim;
      }),
    );

    console.log('[process-completion] Enriched pilgrims:', enrichedPilgrims.length);

    // =====================================================
    // DEBUG: Log complete payload before RPC call
    // =====================================================
    console.log('[process-completion] ==========================================');
    console.log('[process-completion] DEBUG: Full enrichedPilgrims payload:');
    console.log(JSON.stringify(enrichedPilgrims, null, 2));
    console.log('[process-completion] ==========================================');

    // Check specifically for preferred_roomtype in each pilgrim
    enrichedPilgrims.forEach((pilgrim: any, index: number) => {
      console.log(
        `[process-completion] Pilgrim ${index + 1} (booking_pilgrim_id: ${pilgrim.booking_pilgrim_id}):`,
      );
      console.log(`  - preferred_roomtype: ${pilgrim.preferred_roomtype || 'MISSING/NULL'}`);
      console.log(`  - assignedRoom: ${pilgrim.assignedRoom || 'MISSING/NULL'}`);
      console.log(`  - email: ${pilgrim.email || 'NULL'}`);
      console.log(`  - first_name: ${pilgrim.first_name || 'NULL'}`);
    });
    console.log('[process-completion] ==========================================');

    // Step 4: Database Opslag (RPC Call)
    console.log('[process-completion] Calling RPC with token:', token.substring(0, 10) + '...');
    const { data: rpcResult, error: rpcError } = await supabaseAdmin.rpc(
      'rpc_complete_booking_with_pilgrims',
      {
        p_token: token,
        p_pilgrims_data: enrichedPilgrims,
        p_expected_version: bookingVersion || null,
      },
    );

    if (rpcError) {
      console.error('[process-completion] RPC error:', rpcError);

      // Handle specific error cases
      if (rpcError.message?.includes('Token')) {
        return NextResponse.json({ error: rpcError.message }, { status: 400 });
      }

      if (rpcError.message?.includes('Version mismatch')) {
        return NextResponse.json(
          { error: 'Booking was modified concurrently. Please refresh and try again.' },
          { status: 409 },
        );
      }

      if (rpcError.message?.includes('BOOKING_PILGRIM_COUNT_MISMATCH')) {
        return NextResponse.json(
          {
            error:
              'Number of provided pilgrims does not match the booking. Please provide data for all pilgrims.',
          },
          { status: 400 },
        );
      }

      if (rpcError.message?.includes('ROOM_TYPE_BOOKED_MISMATCH')) {
        return NextResponse.json(
          { error: 'Room type mismatch detected. Please contact support.' },
          { status: 400 },
        );
      }

      return NextResponse.json(
        { error: `Failed to complete booking: ${rpcError.message || 'Unknown error'}` },
        { status: 500 },
      );
    }

    if (!rpcResult || rpcResult.length === 0) {
      return NextResponse.json(
        { error: 'No result returned from completion RPC' },
        { status: 500 },
      );
    }

    const result = rpcResult[0];

    // ------------------------------------------------------------------
    // NIEUW: Trigger Alert voor Rolstoelgebruik (Melding #2)
    // ------------------------------------------------------------------
    const wheelchairPilgrims = enrichedPilgrims.filter((p: any) => p.wheelchair_usage);

    if (wheelchairPilgrims.length > 0) {
      try {
        const names = wheelchairPilgrims
          .map((p: any) => `${p.first_name} ${p.last_name}`.trim())
          .join(', ');

        console.log('[process-completion] Wheelchair usage detected for:', names);

        await supabaseAdmin.from('org_alerts').insert({
          organisatie_id: organisationId,
          trip_id: tripId,
          booking_id: result.booking_id,
          category: 'operationeel',
          urgency: 'middel',
          title: 'Speciale zorg: Rolstoel',
          message: `Rolstoel nodig voor: ${names}. Regel assistentie op locatie.`,
          action_link: `/dashboard/organisator/boekingen/${result.booking_id}`,
          is_resolved: false,
        });
      } catch (alertError) {
        console.error('[process-completion] Failed to create wheelchair alert:', alertError);
      }
    }
    // ------------------------------------------------------------------

    // Step 5: Migrate draft documents to final location
    try {
      await migrateDraftDocuments(supabaseAdmin, result.booking_id);
    } catch (migrationError: any) {
      // Non-critical error - log but don't fail the booking
      console.error('[process-completion] Error migrating draft documents:', migrationError);
    }

    // Step 6: Silent Onboarding & Just-in-Time Activatie voor ALLE Pelgrims met Email
    try {
      // Haal booking data op met trip informatie
      const { data: bookingData, error: bookingDataError } = await supabaseAdmin
        .from('bookings')
        .select(
          `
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
            pilgrim_id,
            pilgrims!left(
              email,
              paspoort_vervaldatum
            )
          )
        `,
        )
        .eq('id', result.booking_id)
        .single();

      if (bookingDataError) {
        console.error(
          '[process-completion] Error fetching booking data for activation:',
          bookingDataError,
        );
        // Non-critical error, continue with response
      } else if (bookingData) {
        const allPilgrims = (bookingData.booking_pilgrims as any[]) || [];
        const tripName = (bookingData.trip as any)?.reisnaam || 'uw reis';

        // Haal organisatie data op (eenmalig, voor alle emails)
        const { data: organisationData, error: orgError } = await supabaseAdmin
          .from('organisaties')
          .select('bedrijfsnaam, email, telefoon')
          .eq('id', organisationId)
          .single();

        if (orgError) {
          console.error('[process-completion] Error fetching organisation data:', orgError);
        }

        // Loop door ALLE pelgrims (niet alleen hoofdboeker)
        for (const pilgrim of allPilgrims) {
          // Skip als geen pilgrim_id (niet gekoppeld aan pilgrims tabel)
          if (!pilgrim.pilgrim_id) {
            console.log(
              `[process-completion] Skipping activation for pilgrim ${pilgrim.id}: no pilgrim_id`,
            );
            continue;
          }

          // Prioriteer het emailadres uit de definitieve pilgrims tabel
          // Dit is de single source of truth na het complete-profile formulier
          const rawEmail = (pilgrim.pilgrims as any)?.email || pilgrim.email;
          if (!rawEmail) {
            console.log(
              `[process-completion] Skipping activation for pilgrim ${pilgrim.id}: no email in pilgrims or booking_pilgrims`,
            );
            continue;
          }

          // Check of email niet leeg is na trim
          const email = rawEmail.trim();
          if (!email) {
            console.log(
              `[process-completion] Skipping activation for pilgrim ${pilgrim.id}: empty email`,
            );
            continue;
          }

          console.log(
            `[process-completion] Processing activation for pilgrim: ${email} (type: ${pilgrim.type})`,
          );

          // Haal pilgrim record op om auth_user_id te vinden
          const { data: pilgrimRecord, error: pilgrimError } = await supabaseAdmin
            .from('pilgrims')
            .select('auth_user_id')
            .eq('id', pilgrim.pilgrim_id)
            .single();

          if (pilgrimError || !pilgrimRecord?.auth_user_id) {
            console.warn(
              `[process-completion] No auth_user_id found for pilgrim ${pilgrim.id}, skipping activation`,
            );
            continue;
          }

          // Haal user record op
          const { data: userRecord, error: userError } = await supabaseAdmin
            .from('users')
            .select('id, status')
            .eq('auth_user_id', pilgrimRecord.auth_user_id)
            .eq('organisatie_id', organisationId)
            .single();

          if (userError || !userRecord) {
            console.warn(
              `[process-completion] No user record found for pilgrim ${pilgrim.id}, skipping activation`,
            );
            continue;
          }

          // Bepaal status op basis van trip window
          const { error: statusUpdateError } = await supabaseAdmin.rpc(
            'update_pilgrim_status_for_user',
            {
              p_user_id: userRecord.id,
              p_organisatie_id: organisationId,
            },
          );

          if (statusUpdateError) {
            console.error(
              `[process-completion] Error updating user status for pilgrim ${pilgrim.id}:`,
              statusUpdateError,
            );
            continue;
          }

          // Haal status opnieuw op na update
          const { data: updatedUser, error: refreshError } = await supabaseAdmin
            .from('users')
            .select('status')
            .eq('id', userRecord.id)
            .single();

          if (refreshError || !updatedUser) {
            console.warn(
              `[process-completion] Error fetching updated status for pilgrim ${pilgrim.id}`,
            );
            continue;
          }

          // Conditionele Mail: Alleen als status 'actief' is
          if (updatedUser.status === 'actief') {
            console.log(
              `[process-completion] User is active, sending activation email to ${email}`,
            );

            // Genereer magic link voor password reset
            const siteUrl =
              process.env.NEXT_PUBLIC_SITE_URL ||
              process.env.NEXT_PUBLIC_SUPABASE_URL?.replace('/supabase', '') ||
              'https://rihlaah.com';

            const redirectUrl = `${siteUrl}/reset-password`;

            const { data: linkData, error: linkError } =
              await supabaseAdmin.auth.admin.generateLink({
                type: 'recovery',
                email: email,
                options: {
                  redirectTo: redirectUrl,
                },
              });

            if (linkError || !linkData?.properties?.action_link) {
              console.error(
                `[process-completion] Error generating activation link for ${email}:`,
                linkError,
              );
              continue;
            }

            // Stuur branded activatie email
            const { branding, error: brandingError } =
              await getOrganizationBranding(organisationId);

            if (brandingError) {
              console.warn(
                `[process-completion] Could not load branding for org ${organisationId}: ${brandingError}`,
              );
            }

            const emailResult = await sendBrandedActivationEmail({
              to: email,
              firstName: pilgrim.first_name || 'Beste klant',
              tripName: tripName,
              activationLink: linkData.properties.action_link,
              branding,
              ccOrganisation: true,
              organisationId: organisationId, // From booking context
            });

            if (emailResult.success) {
              console.log(
                `[process-completion] Branded activation email sent successfully to ${email}`,
              );
            } else {
              console.error(
                `[process-completion] Failed to send activation email to ${email}:`,
                emailResult.error,
              );
            }
          } else {
            console.log(
              `[process-completion] User status is inactive for ${email}, skipping activation email (cronjob will handle later)`,
            );
          }

          // ------------------------------------------------------------------
          // NIEUW: Early Warning Paspoort Check (Melding #5 - Early Warning)
          // ------------------------------------------------------------------
          try {
            const trip = bookingData.trip as any;
            if (!trip?.einddatum) {
              console.log(
                `[process-completion] No trip end date available for passport check, skipping`,
              );
            } else {
              // Haal de meest recente paspoort_vervaldatum op uit de pilgrims tabel
              const { data: pilgrimData, error: pilgrimDataError } = await supabaseAdmin
                .from('pilgrims')
                .select('paspoort_vervaldatum, voornaam, achternaam')
                .eq('id', pilgrim.pilgrim_id)
                .single();

              if (pilgrimDataError) {
                console.error(
                  `[process-completion] Error fetching pilgrim data for passport check:`,
                  pilgrimDataError,
                );
              } else if (pilgrimData) {
                const passportExpiryDate = pilgrimData.paspoort_vervaldatum;

                if (!passportExpiryDate) {
                  console.log(
                    `[process-completion] No passport expiry date for pilgrim ${pilgrim.pilgrim_id}, skipping passport check`,
                  );
                } else {
                  // Bereken vereiste vervaldatum: trip.einddatum + 6 maanden
                  const tripEndDate = new Date(trip.einddatum);
                  tripEndDate.setHours(0, 0, 0, 0);
                  const requiredPassportExpiryDate = new Date(tripEndDate);
                  requiredPassportExpiryDate.setMonth(requiredPassportExpiryDate.getMonth() + 6);

                  // Check of paspoort verloopt binnen 6 maanden na reis einde
                  const passportExpiry = new Date(passportExpiryDate);
                  passportExpiry.setHours(0, 0, 0, 0);

                  if (passportExpiry <= requiredPassportExpiryDate) {
                    const pilgrimName =
                      `${pilgrimData.voornaam || pilgrim.first_name} ${pilgrimData.achternaam || pilgrim.last_name}`.trim();
                    const tripName = trip.reisnaam || 'uw reis';

                    console.log(
                      `[process-completion] Early warning: Passport expires too soon for pilgrim ${pilgrimName}`,
                    );

                    await supabaseAdmin.from('org_alerts').insert({
                      organisatie_id: organisationId,
                      trip_id: trip.id,
                      booking_id: result.booking_id,
                      pilgrim_id: pilgrim.pilgrim_id,
                      category: 'documentatie',
                      urgency: 'hoog',
                      title: 'Paspoort risico (Early Warning)',
                      message: `Pelgrim ${pilgrimName} heeft zojuist gegevens ingevuld. Het paspoort verloopt echter binnen 6 maanden na terugkomst van reis: ${tripName}.`,
                      action_link: `/dashboard/organisator/pelgrims/${pilgrim.pilgrim_id}`,
                      is_resolved: false,
                    });

                    console.log(
                      `[process-completion] ✅ Early warning alert created for pilgrim ${pilgrimName}`,
                    );
                  }
                }
              }
            }
          } catch (passportCheckError) {
            // Non-critical error - log but don't fail the booking completion
            console.error(
              '[process-completion] Error in passport early warning check (non-critical):',
              passportCheckError,
            );
          }
          // ------------------------------------------------------------------

          // ------------------------------------------------------------------
          // NIEUW: Visum Aanvraag Taak (Melding: Visum aanvraag starten)
          // ------------------------------------------------------------------
          try {
            const trip = bookingData.trip as any;

            // Haal volledige naam op (prioriteer pilgrims tabel, fallback naar booking_pilgrims)
            const { data: pilgrimNameData, error: pilgrimNameError } = await supabaseAdmin
              .from('pilgrims')
              .select('voornaam, achternaam')
              .eq('id', pilgrim.pilgrim_id)
              .single();

            let fullName: string;
            if (pilgrimNameError || !pilgrimNameData) {
              // Fallback naar booking_pilgrims data
              fullName = `${pilgrim.first_name || ''} ${pilgrim.last_name || ''}`.trim();
            } else {
              fullName =
                `${pilgrimNameData.voornaam || ''} ${pilgrimNameData.achternaam || ''}`.trim();
            }

            if (!fullName) {
              console.log(
                `[process-completion] Could not determine full name for pilgrim ${pilgrim.pilgrim_id}, skipping visa alert`,
              );
            } else {
              await supabaseAdmin.from('org_alerts').insert({
                organisatie_id: organisationId,
                trip_id: trip?.id || null,
                booking_id: result.booking_id,
                pilgrim_id: pilgrim.pilgrim_id,
                category: 'operationeel',
                urgency: 'middel',
                title: 'Visum aanvraag starten',
                message: `Gegevens compleet voor pelgrim ${fullName}. Start de visumprocedure.`,
                action_link: `/dashboard/organisator/pelgrims/${pilgrim.pilgrim_id}`,
                is_resolved: false,
              });

              console.log(
                `[process-completion] ✅ Visa application alert created for pilgrim ${fullName}`,
              );
            }
          } catch (visaAlertError) {
            // Non-critical error - log but don't fail the booking completion
            console.error(
              '[process-completion] Error creating visa application alert (non-critical):',
              visaAlertError,
            );
          }
          // ------------------------------------------------------------------
        }
      }
    } catch (activationError: any) {
      // Non-critical error - log but don't fail the request
      console.error(
        '[process-completion] Error in activation flow (non-critical):',
        activationError,
      );
    }

    // Step 7: Update document verification status to 'Compleet' for all pilgrims
    try {
      // Get all pilgrim_ids from this booking
      const { data: bookingPilgrimsForStatus, error: pilgrimsStatusError } = await supabaseAdmin
        .from('booking_pilgrims')
        .select('pilgrim_id')
        .eq('booking_id', result.booking_id)
        .not('pilgrim_id', 'is', null);

      if (pilgrimsStatusError) {
        console.error(
          '[process-completion] Error fetching pilgrim_ids for status update:',
          pilgrimsStatusError,
        );
      } else if (bookingPilgrimsForStatus && bookingPilgrimsForStatus.length > 0) {
        const pilgrimIds = bookingPilgrimsForStatus.map((bp) => bp.pilgrim_id).filter(Boolean);

        if (pilgrimIds.length > 0) {
          const { error: statusUpdateError } = await supabaseAdmin
            .from('pilgrims')
            .update({
              verificatiestatus_documenten: 'Compleet',
              updated_at: new Date().toISOString(),
            })
            .in('id', pilgrimIds);

          if (statusUpdateError) {
            console.error(
              '[process-completion] Error updating document status:',
              statusUpdateError,
            );
          } else {
            console.log(
              `[process-completion] Updated verificatiestatus_documenten to 'Compleet' for ${pilgrimIds.length} pilgrim(s)`,
            );
          }
        }
      }
    } catch (statusError: any) {
      // Non-critical error - log but don't fail the request
      console.error(
        '[process-completion] Error updating document status (non-critical):',
        statusError,
      );
    }

    // Step 8: Response Handling
    return NextResponse.json(
      {
        ok: true,
        message: 'Booking completed successfully',
        booking_id: result.booking_id,
        booking_number: result.booking_number,
        pilgrims_processed: result.pilgrims_processed,
        version: result.version,
      },
      { status: 200 },
    );
  } catch (error: any) {
    console.error('[process-completion] Unexpected error:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
