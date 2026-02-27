import { NextResponse } from 'next/server';

import { supabaseAdmin } from '@/lib/supabaseAdminClient';
import { supabase } from '@/lib/supabaseClient';

import type { NextRequest} from 'next/server';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;

    console.log('Fetching room occupancy for trip:', tripId);

    // First, let's test if we can find any accommodations at all
    console.log('Testing database connection...');
    const { data: allAccommodations, error: allAccommodationsError } = await supabaseAdmin
      .from('trip_accommodations')
      .select('*')
      .limit(5);

    if (allAccommodationsError) {
      console.error('Error testing database connection:', allAccommodationsError);
      throw new Error(`Database connection error: ${allAccommodationsError.message}`);
    }

    console.log(
      'Database connection test successful. Found accommodations:',
      allAccommodations?.length || 0,
    );
    if (allAccommodations && allAccommodations.length > 0) {
      console.log('Sample accommodation:', allAccommodations[0]);
    }

    // Step 1: Get trip_accommodations for this trip
    console.log('Searching for accommodations with trip_id:', tripId);
    const { data: accommodations, error: accommodationsError } = await supabaseAdmin
      .from('trip_accommodations')
      .select('*')
      .eq('trip_id', tripId)
      .order('check_in_date', { ascending: true });

    if (accommodationsError) {
      console.error('Error fetching accommodations:', accommodationsError);
      throw new Error(`Database error: ${accommodationsError.message}`);
    }

    console.log('Found accommodations:', accommodations?.length || 0);

    if (!accommodations || accommodations.length === 0) {
      console.log('No accommodations found for trip:', tripId);
      return NextResponse.json({
        accommodations: [],
        success: true,
        message: 'No accommodations found for this trip',
      });
    }

    // Process each accommodation
    const accommodationsWithOccupancy = await Promise.all(
      accommodations.map(async (accommodation) => {
        try {
          console.log(
            `Processing accommodation: ${accommodation.id} (${accommodation.hotel_name})`,
          );

          // Step 2: Get room_availability for this accommodation
          const { data: roomAvailability, error: roomAvailabilityError } = await supabaseAdmin
            .from('room_availability')
            .select('*')
            .eq('accommodation_id', accommodation.id)
            .order('room_number', { ascending: true });

          if (roomAvailabilityError) {
            console.error(
              `Error fetching room availability for accommodation ${accommodation.id}:`,
              roomAvailabilityError,
            );
            return {
              ...accommodation,
              total_rooms: 0,
              total_occupied: 0,
              room_types: [],
            };
          }

          if (!roomAvailability || roomAvailability.length === 0) {
            console.log(`No room availability found for accommodation ${accommodation.id}`);
            return {
              ...accommodation,
              total_rooms: 0,
              total_occupied: 0,
              room_types: [],
            };
          }

          console.log(`Found room availability:`, roomAvailability.length, 'rooms');

          // Step 3: Get room_assignments for this accommodation
          const roomIds = roomAvailability.map((room) => room.id);
          const { data: roomAssignments, error: roomAssignmentsError } = await supabaseAdmin
            .from('room_assignments')
            .select(
              `
              *,
              room:room_availability(
                id,
                room_number,
                room_type,
                max_occupancy,
                accommodation_id
              ),
              pilgrim:pilgrims(
                id,
                voornaam,
                achternaam,
                email
              )
            `,
            )
            .in('room_availability_id', roomIds);

          if (roomAssignmentsError) {
            console.error(
              `Error fetching room assignments for accommodation ${accommodation.id}:`,
              roomAssignmentsError,
            );
            return {
              ...accommodation,
              total_rooms: roomAvailability.length,
              total_occupied: 0,
              room_types: [],
            };
          }

          console.log(`Found room assignments:`, roomAssignments?.length || 0);

          // Step 4: Calculate occupancy
          const roomTypesMap = new Map();
          let totalOccupiedRooms = 0;

          // Group rooms by room type and calculate occupancy
          for (const room of roomAvailability) {
            // Count assignments for this room
            const assignmentsForRoom =
              roomAssignments?.filter(
                (assignment) => assignment.room_availability_id === room.id,
              ) || [];

            const currentOccupancy = assignmentsForRoom.length;
            const isFullyOccupied = currentOccupancy >= room.max_occupancy;

            if (isFullyOccupied) {
              totalOccupiedRooms++;
            }

            // Group by room type
            if (!roomTypesMap.has(room.room_type)) {
              roomTypesMap.set(room.room_type, {
                room_type: room.room_type,
                total_rooms_of_type: 0,
                occupied_rooms_of_type: 0,
                rooms: [],
              });
            }

            const roomTypeData = roomTypesMap.get(room.room_type);
            roomTypeData.total_rooms_of_type++;
            if (isFullyOccupied) {
              roomTypeData.occupied_rooms_of_type++;
            }
            roomTypeData.rooms.push({
              id: room.id,
              room_number: room.room_number,
              max_occupancy: room.max_occupancy,
              current_occupancy: currentOccupancy,
              is_fully_occupied: isFullyOccupied,
            });
          }

          const roomTypes = Array.from(roomTypesMap.values()).sort((a, b) =>
            a.room_type.localeCompare(b.room_type),
          );

          console.log(
            `Accommodation ${accommodation.id}: ${totalOccupiedRooms}/${roomAvailability.length} rooms occupied`,
          );

          return {
            ...accommodation,
            total_rooms: roomAvailability.length,
            total_occupied: totalOccupiedRooms,
            room_types: roomTypes,
          };
        } catch (error) {
          console.error(`Error processing accommodation ${accommodation.id}:`, error);
          return {
            ...accommodation,
            total_rooms: 0,
            total_occupied: 0,
            room_types: [],
          };
        }
      }),
    );

    return NextResponse.json({
      accommodations: accommodationsWithOccupancy,
      success: true,
    });
  } catch (error) {
    console.error('Error fetching room occupancy data:', error);
    return NextResponse.json(
      {
        error: 'Failed to fetch room occupancy data',
        details: error instanceof Error ? error.message : 'Unknown error',
        success: false,
      },
      { status: 500 },
    );
  }
}
