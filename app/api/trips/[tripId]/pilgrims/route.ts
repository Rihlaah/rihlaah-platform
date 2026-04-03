import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import type { NextRequest} from 'next/server';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;
    const body = await request.json();
    const { pilgrimId } = body;

    if (!pilgrimId) {
      return NextResponse.json({ error: 'pilgrimId is required' }, { status: 400 });
    }

    // Get access token from Authorization header
    const authHeader = request.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 },
      );
    }

    const accessToken = authHeader.substring(7);
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );

    // Verify user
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

    // Get user from database
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('role, organisatie_id')
      .eq('auth_user_id', user.id)
      .single();

    if (dbError || !dbUser) {
      return NextResponse.json(
        { error: 'Unauthorized - User not found in database' },
        { status: 401 },
      );
    }

    // Check if user is organisator or admin
    const { hasAnyRole } = await import('@/lib/helpers/role-utils');
    if (!hasAnyRole(dbUser.role, ['organisator', 'admin'])) {
      return NextResponse.json(
        { error: 'Unauthorized - Organisator or admin access required' },
        { status: 403 },
      );
    }

    // Get trip to verify organisatie_id
    const { data: tripData, error: tripError } = await supabaseAdmin
      .from('trips')
      .select('organisatie_id')
      .eq('id', tripId)
      .single();

    if (tripError || !tripData) {
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    }

    // Verify organisatie_id matches (unless admin)
    const { hasRole } = await import('@/lib/helpers/role-utils');
    if (hasRole(dbUser.role, 'organisator') && dbUser.organisatie_id !== tripData.organisatie_id) {
      return NextResponse.json(
        { error: 'Forbidden - Cannot add pilgrims to trips from other organisations' },
        { status: 403 },
      );
    }

    // Add pilgrim to trip
    const { data: linkData, error: linkError } = await supabaseAdmin
      .from('trip_pilgrims')
      .insert({
        trip_id: tripId,
        pilgrim_id: pilgrimId,
      })
      .select()
      .single();

    if (linkError) {
      console.error('Error adding pilgrim to trip:', linkError);
      return NextResponse.json({ error: `Database error: ${linkError.message}` }, { status: 500 });
    }

    // Update pilgrim status based on trip window
    console.log(
      `🔄 Starting status update for pilgrim ${pilgrimId}, trip ${tripId}, organisatie ${tripData.organisatie_id}`,
    );
    try {
      // Get user_id for this pilgrim
      const { data: pilgrimData, error: pilgrimError } = await supabaseAdmin
        .from('pilgrims')
        .select('auth_user_id')
        .eq('id', pilgrimId)
        .single();

      console.log(`📊 Pilgrim data lookup:`, { pilgrimData, pilgrimError });

      if (!pilgrimError && pilgrimData?.auth_user_id) {
        console.log(`✅ Found pilgrim with auth_user_id: ${pilgrimData.auth_user_id}`);

        // Get user record to find user_id
        const { data: userRecord, error: userError } = await supabaseAdmin
          .from('users')
          .select('id')
          .eq('auth_user_id', pilgrimData.auth_user_id)
          .eq('organisatie_id', tripData.organisatie_id)
          .single();

        console.log(`📊 User record lookup:`, { userRecord, userError });

        if (!userError && userRecord?.id) {
          console.log(
            `🔄 Calling update_pilgrim_status_for_user for user ${userRecord.id}, organisatie ${tripData.organisatie_id}`,
          );

          // Call database function to update status
          const { data: rpcResult, error: statusError } = await supabaseAdmin.rpc(
            'update_pilgrim_status_for_user',
            {
              p_user_id: userRecord.id,
              p_organisatie_id: tripData.organisatie_id,
            },
          );

          console.log(`📊 RPC call result:`, { rpcResult, statusError });

          if (statusError) {
            console.error(`❌ Error updating status for pilgrim ${pilgrimId}:`, statusError);
            console.error('Status error details:', JSON.stringify(statusError, null, 2));
          } else {
            console.log('✅ Updated pilgrim status based on trip window');

            // Verify the update
            const { data: updatedUser, error: verifyError } = await supabaseAdmin
              .from('users')
              .select('status')
              .eq('id', userRecord.id)
              .eq('organisatie_id', tripData.organisatie_id)
              .single();

            if (!verifyError && updatedUser) {
              console.log(`✅ Verified status update: ${updatedUser.status}`);
            } else {
              console.warn(`⚠️ Could not verify status update:`, { verifyError, updatedUser });
            }
          }
        } else {
          console.warn(`⚠️ Could not find user record:`, {
            userError,
            userRecord,
            auth_user_id: pilgrimData.auth_user_id,
            organisatie_id: tripData.organisatie_id,
          });
        }
      } else {
        console.warn(`⚠️ Could not find pilgrim data:`, { pilgrimError, pilgrimData, pilgrimId });
      }
    } catch (error) {
      console.error(`❌ Exception in status update for pilgrim ${pilgrimId}:`, error);
      console.error('Error stack:', error instanceof Error ? error.stack : 'No stack trace');
      // Don't fail the request if status update fails
    }

    return NextResponse.json({
      success: true,
      data: linkData,
    });
  } catch (error) {
    console.error('Error in POST /api/trips/[tripId]/pilgrims:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
