import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import type { NextRequest} from 'next/server';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

// ============================================
// Types
// ============================================

interface BookingCluster {
  bookingNumber: string | null;
  pilgrimIds: string[];
  size: number;
}

interface GroupState {
  id: string;
  groupName: string;
  currentSize: number;
  maxSize: number;
  availableSpace: number;
}

interface Assignment {
  trip_id: string;
  group_id: string;
  pilgrim_id: string;
}

// ============================================
// Main Handler
// ============================================

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;

    console.log('🔄 Refreshing groups for trip:', tripId);
    console.log('📋 Using Smart Grouping Algorithm: Largest Booking First + Best Fit');

    // ============================================
    // STEP 1: Trip Validatie & Max Groepsgrootte
    // ============================================

    const { data: tripData, error: tripError } = await supabase
      .from('trips')
      .select('begeleider_id, organisatie_id, max_groepsgrootte, status')
      .eq('id', tripId)
      .single();

    if (tripError) {
      console.error('❌ Error fetching trip:', tripError);
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    }

    if (tripData?.status === 'gearchiveerd') {
      return NextResponse.json(
        { error: 'Cannot refresh groups for archived trips' },
        { status: 403 },
      );
    }

    // Determine max group size
    let maxGroupSize = 15; // Default fallback
    if (tripData?.max_groepsgrootte) {
      maxGroupSize = tripData.max_groepsgrootte;
      console.log(`📊 Using trip-specific max group size: ${maxGroupSize}`);
    } else if (tripData?.organisatie_id) {
      try {
        const { data: settingsData } = await supabase
          .from('trip_settings')
          .select('max_groepsgrootte')
          .eq('organisatie_id', tripData.organisatie_id)
          .single();

        if (settingsData?.max_groepsgrootte) {
          maxGroupSize = settingsData.max_groepsgrootte;
          console.log(`📊 Using organization default max group size: ${maxGroupSize}`);
        }
      } catch (settingsError) {
        console.log('⚠️ Could not get trip settings, using default group size:', settingsError);
      }
    }

    // ============================================
    // STEP 2: Haal Pelgrims op met Booking Numbers
    // ============================================

    const { data: tripPilgrims, error: pilgrimsError } = await supabase
      .from('trip_pilgrims')
      .select('pilgrim_id, booking_number')
      .eq('trip_id', tripId);

    if (pilgrimsError) {
      console.error('❌ Error fetching trip pilgrims:', pilgrimsError);
      return NextResponse.json({ error: 'Failed to fetch pilgrims' }, { status: 500 });
    }

    if (!tripPilgrims || tripPilgrims.length === 0) {
      console.log('ℹ️ No pilgrims found for this trip');
      return NextResponse.json({ message: 'No pilgrims to assign to groups' });
    }

    // Validate pilgrim IDs exist
    const pilgrimIds = tripPilgrims
      .map((tp) => tp.pilgrim_id)
      .filter((id): id is string => id != null);

    if (pilgrimIds.length === 0) {
      console.log('ℹ️ No valid pilgrim IDs found');
      return NextResponse.json({ message: 'No valid pilgrims to assign to groups' });
    }

    const { data: validPilgrims, error: validateError } = await supabase
      .from('pilgrims')
      .select('id')
      .in('id', pilgrimIds);

    if (validateError) {
      console.error('❌ Error validating pilgrim IDs:', validateError);
      return NextResponse.json({ error: 'Failed to validate pilgrims' }, { status: 500 });
    }

    const validPilgrimIds = new Set(validPilgrims?.map((p) => p.id) || []);
    const finalTripPilgrims = tripPilgrims.filter(
      (tp) => tp.pilgrim_id != null && validPilgrimIds.has(tp.pilgrim_id),
    );

    if (finalTripPilgrims.length === 0) {
      console.log('ℹ️ No valid pilgrims found after validation');
      return NextResponse.json({ message: 'No valid pilgrims to assign to groups' });
    }

    console.log(`✅ Validated ${finalTripPilgrims.length} valid pilgrims`);

    // ============================================
    // STEP 3: Groepeer Pelgrims per Booking Number
    // ============================================

    const bookingClusters = new Map<string | null, string[]>();

    for (const tripPilgrim of finalTripPilgrims) {
      const bookingNumber = tripPilgrim.booking_number?.trim() || null;

      if (!bookingClusters.has(bookingNumber)) {
        bookingClusters.set(bookingNumber, []);
      }

      if (tripPilgrim.pilgrim_id) {
        bookingClusters.get(bookingNumber)!.push(tripPilgrim.pilgrim_id);
      }
    }

    // Convert to array and sort by size (largest first)
    const clusters: BookingCluster[] = Array.from(bookingClusters.entries())
      .map(([bookingNumber, pilgrimIds]) => ({
        bookingNumber,
        pilgrimIds,
        size: pilgrimIds.length,
      }))
      .sort((a, b) => b.size - a.size); // Largest first

    console.log(`📦 Created ${clusters.length} booking clusters`);
    console.log(
      `   - Clusters with booking number: ${clusters.filter((c) => c.bookingNumber !== null).length}`,
    );
    console.log(
      `   - Individual pilgrims (no booking): ${clusters.filter((c) => c.bookingNumber === null).length}`,
    );
    console.log(`   - Largest cluster: ${clusters[0]?.size || 0} pilgrims`);

    // ============================================
    // STEP 4: Verwijder Bestaande Groepen
    // ============================================

    console.log('🗑️ Deleting existing groups...');

    const { data: existingGroups, error: groupsFetchError } = await supabase
      .from('groups')
      .select('id')
      .eq('trip_id', tripId);

    if (groupsFetchError) {
      console.error('❌ Error fetching existing groups:', groupsFetchError);
      return NextResponse.json({ error: 'Failed to fetch existing groups' }, { status: 500 });
    }

    // Delete group_pilgrims first (CASCADE would do this, but explicit is clearer)
    if (existingGroups && existingGroups.length > 0) {
      const groupIds = existingGroups.map((g) => g.id);
      const { error: deletePilgrimsError } = await supabase
        .from('group_pilgrims')
        .delete()
        .in('group_id', groupIds);

      if (deletePilgrimsError) {
        console.error('❌ Error deleting group_pilgrims:', deletePilgrimsError);
        return NextResponse.json(
          { error: 'Failed to delete existing group assignments' },
          { status: 500 },
        );
      }
    }

    // Delete groups
    const { error: deleteGroupsError } = await supabase
      .from('groups')
      .delete()
      .eq('trip_id', tripId);

    if (deleteGroupsError) {
      console.error('❌ Error deleting groups:', deleteGroupsError);
      return NextResponse.json({ error: 'Failed to delete existing groups' }, { status: 500 });
    }

    console.log('✅ Deleted all existing groups');

    // ============================================
    // STEP 5: Best Fit Algoritme
    // ============================================

    console.log('🧠 Running Best Fit algorithm...');

    const groups: GroupState[] = [];
    const assignments: Assignment[] = [];
    const forcedSplits: string[] = []; // Track booking numbers that were forced to split

    // Helper: Get or create group with available space
    const getOrCreateGroup = async (requiredSpace: number): Promise<GroupState> => {
      // First, try to find existing group with enough space
      for (const group of groups) {
        if (group.availableSpace >= requiredSpace) {
          return group;
        }
      }

      // No group has enough space, create a new one
      const groupNumber = groups.length + 1;
      const { data: newGroup, error: createError } = await supabase
        .from('groups')
        .insert({
          trip_id: tripId,
          group_name: `Groep ${groupNumber}`,
          guide_id: groupNumber === 1 ? tripData.begeleider_id : null,
          max_pilgrims: maxGroupSize,
        })
        .select()
        .single();

      if (createError || !newGroup) {
        throw new Error(`Failed to create group: ${createError?.message || 'Unknown error'}`);
      }

      const newGroupState: GroupState = {
        id: newGroup.id,
        groupName: newGroup.group_name,
        currentSize: 0,
        maxSize: maxGroupSize,
        availableSpace: maxGroupSize,
      };

      groups.push(newGroupState);
      console.log(`🆕 Created ${newGroupState.groupName} (ID: ${newGroupState.id})`);

      return newGroupState;
    };

    // Helper: Find group with most available space
    const findGroupWithMostSpace = (): GroupState | null => {
      return groups.reduce(
        (best, current) => {
          if (!best) {return current;}
          return current.availableSpace > best.availableSpace ? current : best;
        },
        null as GroupState | null,
      );
    };

    // Process each cluster
    for (const cluster of clusters) {
      let remainingPilgrims = [...cluster.pilgrimIds];

      // Try to place entire cluster in one group
      if (cluster.size <= maxGroupSize) {
        const targetGroup = await getOrCreateGroup(cluster.size);

        if (targetGroup.availableSpace >= cluster.size) {
          // Perfect fit! Assign entire cluster
          for (const pilgrimId of remainingPilgrims) {
            assignments.push({
              trip_id: tripId,
              group_id: targetGroup.id,
              pilgrim_id: pilgrimId,
            });
          }

          targetGroup.currentSize += cluster.size;
          targetGroup.availableSpace -= cluster.size;

          console.log(
            `✅ Assigned entire cluster ${cluster.bookingNumber || '(no booking)'} ` +
              `(${cluster.size} pilgrims) to ${targetGroup.groupName} ` +
              `(${targetGroup.currentSize}/${targetGroup.maxSize})`,
          );

          remainingPilgrims = [];
        }
      }

      // If cluster didn't fit entirely, split it
      if (remainingPilgrims.length > 0) {
        if (cluster.bookingNumber) {
          forcedSplits.push(cluster.bookingNumber);
          console.warn(
            `⚠️ Booking ${cluster.bookingNumber} forced split: ` +
              `${cluster.size} pilgrims cannot fit in single group (max: ${maxGroupSize})`,
          );
        }

        // Fill groups until all pilgrims are assigned
        while (remainingPilgrims.length > 0) {
          const targetGroup = findGroupWithMostSpace() || (await getOrCreateGroup(1));

          if (targetGroup.availableSpace > 0) {
            const pilgrimsToAssign = remainingPilgrims.splice(0, targetGroup.availableSpace);

            for (const pilgrimId of pilgrimsToAssign) {
              assignments.push({
                trip_id: tripId,
                group_id: targetGroup.id,
                pilgrim_id: pilgrimId,
              });
            }

            targetGroup.currentSize += pilgrimsToAssign.length;
            targetGroup.availableSpace -= pilgrimsToAssign.length;

            console.log(
              `📦 Assigned ${pilgrimsToAssign.length} pilgrims from cluster ` +
                `${cluster.bookingNumber || '(no booking)'} to ${targetGroup.groupName} ` +
                `(${targetGroup.currentSize}/${targetGroup.maxSize})`,
            );
          } else {
            // Group is full, create new one
            await getOrCreateGroup(1);
          }
        }
      }
    }

    // ============================================
    // STEP 6: Batch Insert Alle Toewijzingen
    // ============================================

    if (assignments.length === 0) {
      console.log('ℹ️ No assignments to make');
      return NextResponse.json({
        message: 'No assignments to make',
        groupsCreated: groups.length,
        pilgrimsAssigned: 0,
      });
    }

    console.log(`💾 Batch inserting ${assignments.length} assignments...`);

    // Batch insert in chunks of 1000 (Supabase limit)
    const BATCH_SIZE = 1000;
    let insertedCount = 0;

    for (let i = 0; i < assignments.length; i += BATCH_SIZE) {
      const batch = assignments.slice(i, i + BATCH_SIZE);

      const { error: insertError } = await supabase.from('group_pilgrims').insert(batch);

      if (insertError) {
        console.error('❌ Error batch inserting assignments:', insertError);
        return NextResponse.json(
          {
            error: 'Failed to assign pilgrims to groups',
            details: insertError.message,
          },
          { status: 500 },
        );
      }

      insertedCount += batch.length;
      console.log(
        `   ✅ Inserted batch ${Math.floor(i / BATCH_SIZE) + 1} (${batch.length} assignments)`,
      );
    }

    console.log(`✅ Successfully assigned ${insertedCount} pilgrims to ${groups.length} groups`);

    if (forcedSplits.length > 0) {
      console.warn(
        `⚠️ ${forcedSplits.length} booking(s) were forced to split across multiple groups`,
      );
    }

    // ============================================
    // STEP 7: Return Response
    // ============================================

    return NextResponse.json({
      message: 'Groups refreshed successfully',
      groupsCreated: groups.length,
      pilgrimsAssigned: insertedCount,
      forcedSplits: forcedSplits.length,
      warnings:
        forcedSplits.length > 0
          ? [
              `${forcedSplits.length} booking(s) were split across multiple groups due to size constraints`,
            ]
          : [],
    });
  } catch (error) {
    console.error('❌ Error refreshing groups:', error);
    return NextResponse.json(
      {
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
