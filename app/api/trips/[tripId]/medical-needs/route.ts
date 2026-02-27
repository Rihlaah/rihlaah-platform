import { NextResponse } from 'next/server';

import { supabaseAdmin } from '@/lib/supabaseAdminClient';

import type { NextRequest} from 'next/server';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;

    console.log('Fetching medical needs for trip:', tripId);

    // Get all pilgrims linked to this trip
    const { data: pilgrims, error: pilgrimsError } = await supabaseAdmin
      .from('trip_pilgrims')
      .select(
        `
        pilgrim:pilgrims(
          id,
          voornaam,
          achternaam,
          medische_aandoeningen,
          rolstoel
        )
      `,
      )
      .eq('trip_id', tripId);

    if (pilgrimsError) {
      console.error('Error fetching pilgrims:', pilgrimsError);
      throw new Error(`Database error: ${pilgrimsError.message}`);
    }

    if (!pilgrims || pilgrims.length === 0) {
      return NextResponse.json({
        medicalConditions: [],
        mobilityNeeds: {
          rolstoel: 0,
        },
        totalPilgrims: 0,
        success: true,
        message: 'No pilgrims found for this trip',
      });
    }

    // Process medical conditions
    const medicalConditionsMap = new Map();
    let totalPilgrims = 0;
    let rolstoelCount = 0;

    for (const tripPilgrim of pilgrims) {
      const pilgrim = tripPilgrim.pilgrim as any;
      if (!pilgrim) {continue;}

      totalPilgrims++;

      // Count wheelchair users
      if (pilgrim.rolstoel) {
        rolstoelCount++;
      }

      // Process medical conditions
      if (pilgrim.medische_aandoeningen && pilgrim.medische_aandoeningen.trim()) {
        // Split by common delimiters and clean up
        const conditions = pilgrim.medische_aandoeningen
          .split(/[,;.\n\r]+/)
          .map((condition: string) => condition.trim())
          .filter((condition: string) => condition.length > 0);

        for (const condition of conditions) {
          // Normalize condition name (capitalize first letter)
          const normalizedCondition =
            condition.charAt(0).toUpperCase() + condition.slice(1).toLowerCase();

          if (medicalConditionsMap.has(normalizedCondition)) {
            medicalConditionsMap.set(
              normalizedCondition,
              medicalConditionsMap.get(normalizedCondition) + 1,
            );
          } else {
            medicalConditionsMap.set(normalizedCondition, 1);
          }
        }
      }
    }

    // Convert map to array and sort by count (descending)
    const medicalConditions = Array.from(medicalConditionsMap.entries())
      .map(([condition, count]) => ({
        condition,
        count,
        percentage: totalPilgrims > 0 ? Math.round((count / totalPilgrims) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    const mobilityNeeds = {
      rolstoel: rolstoelCount,
    };

    console.log('Medical needs data:', {
      totalPilgrims,
      medicalConditions: medicalConditions.length,
      rolstoelCount,
    });

    return NextResponse.json({
      medicalConditions,
      mobilityNeeds,
      totalPilgrims,
      success: true,
    });
  } catch (error) {
    console.error('Error fetching medical needs data:', error);
    return NextResponse.json(
      {
        error: 'Failed to fetch medical needs data',
        details: error instanceof Error ? error.message : 'Unknown error',
        success: false,
      },
      { status: 500 },
    );
  }
}
