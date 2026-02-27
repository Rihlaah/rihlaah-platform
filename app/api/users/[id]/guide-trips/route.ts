import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import type { NextRequest} from 'next/server';

// Initialize Supabase Admin Client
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

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: userId } = await params;
  console.log(`[API] Getting active trips with groups for guide user ID: ${userId}`);

  try {
    // First get the user to find their auth_user_id
    const { data: user, error: userError } = await supabaseAdmin
      .from('users')
      .select('auth_user_id, role')
      .eq('id', userId)
      .single();

    if (userError || !user) {
      console.log(`[API] User not found: ${userId}`);
      return NextResponse.json({ trips: [] }, { status: 200 });
    }

    const { hasRole } = await import('@/lib/roleUtils');
    if (!hasRole(user.role, 'guide')) {
      console.log(`[API] User is not a guide: ${user.role}`);
      return NextResponse.json({ trips: [] }, { status: 200 });
    }

    if (!user.auth_user_id) {
      console.log(`[API] User has no auth_user_id`);
      return NextResponse.json({ trips: [] }, { status: 200 });
    }

    console.log(`[API] Finding guide for auth_user_id: ${user.auth_user_id}`);

    // Find the guide by auth_user_id
    const { data: guide, error: guideError } = await supabaseAdmin
      .from('guides')
      .select('id')
      .eq('auth_user_id', user.auth_user_id)
      .single();

    if (guideError) {
      if (guideError.code === 'PGRST116') {
        // No rows found
        console.log(`[API] No guide found for auth_user_id: ${user.auth_user_id}`);
        return NextResponse.json({ trips: [] }, { status: 200 });
      }
      console.error(`[API] Guide query error:`, guideError);
      return NextResponse.json({ trips: [] }, { status: 200 });
    }

    if (!guide) {
      console.log(`[API] No guide found for auth_user_id: ${user.auth_user_id}`);
      return NextResponse.json({ trips: [] }, { status: 200 });
    }

    console.log(`[API] Found guide: ${guide.id}`);

    // Get trips where guide is directly assigned (via trips.begeleider_id) with active status
    const { data: directTrips, error: directError } = await supabaseAdmin
      .from('trips')
      .select('id, reisnaam, status')
      .eq('begeleider_id', guide.id)
      .in('status', ['op_reis', 'gepland']);

    if (directError) {
      console.error(`[API] Error fetching direct trips:`, directError);
      // Continue with groups query
    }

    // Get trips where guide is assigned via groups (via groups.guide_id) with active status
    const { data: groupData, error: groupError } = await supabaseAdmin
      .from('groups')
      .select(
        `
        id,
        group_name,
        trip:trips!inner(
          id,
          reisnaam,
          status
        )
      `,
      )
      .eq('guide_id', guide.id);

    if (groupError) {
      console.error(`[API] Error fetching groups:`, groupError);
      return NextResponse.json({ trips: [] }, { status: 200 });
    }

    // Combine trips from both sources
    const tripMap = new Map<string, { reisnaam: string; groups: string[] }>();

    // Add direct trips (these don't have groups, so we'll show them without group name)
    if (directTrips) {
      directTrips.forEach((trip) => {
        if (!tripMap.has(trip.id)) {
          tripMap.set(trip.id, {
            reisnaam: trip.reisnaam,
            groups: [], // Direct trips don't have groups
          });
        }
      });
    }

    // Add trips from groups (filter for active trips only)
    if (groupData) {
      groupData.forEach((group: any) => {
        if (group.trip && (group.trip.status === 'op_reis' || group.trip.status === 'gepland')) {
          const tripId = group.trip.id;
          const tripName = group.trip.reisnaam;
          const groupName = group.group_name;

          if (tripMap.has(tripId)) {
            // Trip already exists, add group name to it
            const existingTrip = tripMap.get(tripId)!;
            if (groupName && !existingTrip.groups.includes(groupName)) {
              existingTrip.groups.push(groupName);
            }
          } else {
            // New trip, add it with this group
            tripMap.set(tripId, {
              reisnaam: tripName,
              groups: groupName ? [groupName] : [],
            });
          }
        }
      });
    }

    // Transform to array format: "Reisnaam - Groepsnaam" or just "Reisnaam" if no groups
    const trips = Array.from(tripMap.entries()).map(([tripId, tripData]) => {
      if (tripData.groups.length > 0) {
        // Join all groups with comma if multiple, or show single group
        const groupsText = tripData.groups.join(', ');
        return `${tripData.reisnaam} - ${groupsText}`;
      } else {
        // Direct trip without groups
        return tripData.reisnaam;
      }
    });

    console.log(`[API] Found ${trips.length} active trips for guide:`, trips);

    return NextResponse.json({ trips }, { status: 200 });
  } catch (error) {
    console.error(`[API] Exception:`, error);
    return NextResponse.json(
      {
        error: 'Internal Server Error',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
