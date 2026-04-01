import 'dayjs/locale/nl';

import { NextResponse } from 'next/server';

import dayjs from 'dayjs';

import { tripService } from '@/lib/database';
import { getSupabaseAdmin } from '@/lib/supabase';
const supabaseAdmin = getSupabaseAdmin();

import type { NextRequest} from 'next/server';

// Set Dutch locale for dayjs
dayjs.locale('nl');

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;

    // Check if trip is archived
    const isArchived = await tripService.isArchived(tripId);
    if (isArchived) {
      return NextResponse.json(
        {
          error: 'Cannot modify activities: trip is archived',
        },
        { status: 403 },
      );
    }

    const body = await request.json();

    // Check if this is a single activity creation or bulk generation
    if (body.datum && body.tijd && body.naam) {
      // Single activity creation
      return await createSingleActivity(tripId, body);
    } else {
      // Bulk generation (existing functionality)
      const { overwrite } = body;
      return await generateBulkActivities(tripId, overwrite);
    }
  } catch (error) {
    console.error('Error in schedule POST:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function createSingleActivity(tripId: string, activityData: any) {
  try {
    // Validate required fields
    if (!activityData.datum || !activityData.tijd || !activityData.naam) {
      return NextResponse.json({ error: 'Datum, tijd en naam zijn verplicht' }, { status: 400 });
    }

    // Create the activity with all fields including new ones
    const insertData: any = {
      reis_id: tripId,
      datum: activityData.datum,
      tijd: activityData.tijd,
      naam: activityData.naam,
      omschrijving: activityData.omschrijving || '',
      opmerkingen: activityData.opmerkingen || null,
      // New fields for Acties/Adhoc functionality
      activity_type: activityData.activity_type || null,
      deadline_tijd: activityData.deadline_tijd || null,
      verzend_notificatie: activityData.verzend_notificatie ?? false,
      toon_in_schema: activityData.toon_in_schema ?? true,
      type_reactie: activityData.type_reactie || null,
      doelgroep: activityData.doelgroep || null,
      // Handmatig toegevoegde activiteiten krijgen is_manual: true (standaard)
      is_manual: activityData.is_manual !== undefined ? activityData.is_manual : true,
    };

    console.log('TripSchedule API - Inserting into DB:', insertData);

    const { data, error } = await supabaseAdmin
      .from('activiteiten')
      .insert(insertData)
      .select()
      .single();

    if (error) {
      console.error('Error creating activity:', error);
      return NextResponse.json({ error: 'Failed to create activity' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      activity: data,
      message: 'Activiteit succesvol aangemaakt',
    });
  } catch (error) {
    console.error('Error in single activity creation:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function generateBulkActivities(tripId: string, overwrite: boolean) {
  try {
    // Get trip with all details
    const { data: trip, error: tripError } = await supabaseAdmin
      .from('trips')
      .select(
        `
        *,
        flights:trip_flights(*),
        accommodations:trip_accommodations(*),
        transport:trip_transport(*)
      `,
      )
      .eq('id', tripId)
      .single();

    if (tripError) {
      console.error('Error fetching trip:', tripError);
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 });
    }

    // Check if system-generated activities already exist
    // First try with is_manual field, fallback to all activities if field doesn't exist
    let existingActivities;
    let activitiesError;

    try {
      const result = await supabaseAdmin
        .from('activiteiten')
        .select('*') // Get all fields including opmerkingen
        .eq('reis_id', tripId)
        .eq('is_manual', false); // Only check system-generated activities

      existingActivities = result.data;
      activitiesError = result.error;
    } catch (error) {
      // Fallback: if is_manual field doesn't exist, check all activities
      const result = await supabaseAdmin
        .from('activiteiten')
        .select('*') // Get all fields including opmerkingen
        .eq('reis_id', tripId);

      existingActivities = result.data;
      activitiesError = result.error;
    }

    if (activitiesError) {
      console.error('Error checking existing activities:', activitiesError);
      return NextResponse.json({ error: 'Database error' }, { status: 500 });
    }

    // If system activities exist and not overwriting, return conflict
    if (existingActivities && existingActivities.length > 0 && !overwrite) {
      return NextResponse.json(
        {
          error: 'System activities already exist',
          hasExistingActivities: true,
        },
        { status: 409 },
      );
    }

    // Create a map of existing activities by unique key (datum, tijd, naam) to preserve opmerkingen
    const existingActivitiesMap = new Map<string, any>();
    // Also create a map by datum and naam (without tijd) to find activities when tijd changes
    const existingActivitiesByDatumNaam = new Map<string, any>();

    if (existingActivities && existingActivities.length > 0) {
      existingActivities.forEach((activity: any) => {
        // Normalize tijd to HH:MM format (remove seconds if present)
        const normalizedTijd = activity.tijd ? activity.tijd.substring(0, 5) : '';
        // Normalize naam (trim whitespace)
        const normalizedNaam = activity.naam ? activity.naam.trim() : '';
        // Create a unique key based on datum, normalized tijd, and normalized naam
        const key = `${activity.datum}_${normalizedTijd}_${normalizedNaam}`;
        existingActivitiesMap.set(key, activity);

        // Also store by datum and naam only (for matching when tijd changes)
        const datumNaamKey = `${activity.datum}_${normalizedNaam}`;
        // Store the activity with opmerkingen if it exists, or keep the existing one if it already has opmerkingen
        if (
          !existingActivitiesByDatumNaam.has(datumNaamKey) ||
          (activity.opmerkingen && activity.opmerkingen !== null && activity.opmerkingen !== '')
        ) {
          existingActivitiesByDatumNaam.set(datumNaamKey, activity);
        }

        console.log('Storing existing activity:', {
          key,
          datumNaamKey,
          opmerkingen: activity.opmerkingen,
          opmerkingenType: typeof activity.opmerkingen,
          opmerkingenIsNull: activity.opmerkingen === null,
          opmerkingenIsEmpty: activity.opmerkingen === '',
        });
      });
    }

    // Generate activities based on trip data
    const activities = generateActivitiesFromTripData(trip);

    // Preserve opmerkingen from existing activities by matching on datum, tijd, and naam
    activities.forEach((activity: any) => {
      // Normalize tijd to HH:MM format (remove seconds if present)
      const normalizedTijd = activity.tijd ? activity.tijd.substring(0, 5) : '';
      // Normalize naam (trim whitespace)
      const normalizedNaam = activity.naam ? activity.naam.trim() : '';
      const key = `${activity.datum}_${normalizedTijd}_${normalizedNaam}`;
      const existingActivity = existingActivitiesMap.get(key);

      // Also try to match by datum and naam only (in case tijd has changed)
      const datumNaamKey = `${activity.datum}_${normalizedNaam}`;
      const existingActivityByDatumNaam = existingActivitiesByDatumNaam.get(datumNaamKey);

      console.log('Matching activity:', {
        key,
        datumNaamKey,
        foundExact: !!existingActivity,
        foundByDatumNaam: !!existingActivityByDatumNaam,
        existingOpmerkingen:
          existingActivity?.opmerkingen || existingActivityByDatumNaam?.opmerkingen,
        existingOpmerkingenType: typeof (
          existingActivity?.opmerkingen || existingActivityByDatumNaam?.opmerkingen
        ),
        existingOpmerkingenIsNull:
          (existingActivity?.opmerkingen || existingActivityByDatumNaam?.opmerkingen) === null,
        existingOpmerkingenIsEmpty:
          (existingActivity?.opmerkingen || existingActivityByDatumNaam?.opmerkingen) === '',
      });

      // Preserve opmerkingen if they exist (not null and not empty string)
      // First try exact match, then try match by datum and naam only
      const activityWithOpmerkingen = existingActivity || existingActivityByDatumNaam;
      if (
        activityWithOpmerkingen &&
        activityWithOpmerkingen.opmerkingen !== null &&
        activityWithOpmerkingen.opmerkingen !== ''
      ) {
        activity.opmerkingen = activityWithOpmerkingen.opmerkingen;
        console.log('Preserved opmerkingen:', activity.opmerkingen);
      } else {
        console.log('No opmerkingen to preserve for activity:', key);
      }
    });

    // If overwriting, update existing activities or insert new ones
    if (overwrite && existingActivities && existingActivities.length > 0) {
      const activitiesToUpdate: any[] = [];
      const activitiesToInsert: any[] = [];
      const existingActivityIds = new Set<string>();

      // Match existing activities with new ones
      activities.forEach((newActivity: any) => {
        const normalizedTijd = newActivity.tijd ? newActivity.tijd.substring(0, 5) : '';
        const normalizedNaam = newActivity.naam ? newActivity.naam.trim() : '';
        const key = `${newActivity.datum}_${normalizedTijd}_${normalizedNaam}`;
        const existingActivity = existingActivitiesMap.get(key);

        // Also try to match by datum and naam only (in case tijd has changed)
        const datumNaamKey = `${newActivity.datum}_${normalizedNaam}`;
        const existingActivityByDatumNaam = existingActivitiesByDatumNaam.get(datumNaamKey);

        // Prefer exact match, but fall back to datum+naam match if exact match not found
        const matchedActivity = existingActivity || existingActivityByDatumNaam;

        if (matchedActivity && matchedActivity.id) {
          // Update existing activity (preserve opmerkingen if new activity doesn't have them)
          const activityToUpdate = {
            id: matchedActivity.id,
            ...newActivity,
          };

          // If new activity doesn't have opmerkingen but existing one does, preserve it
          if (
            (!newActivity.opmerkingen ||
              newActivity.opmerkingen === null ||
              newActivity.opmerkingen === '') &&
            matchedActivity.opmerkingen &&
            matchedActivity.opmerkingen !== null &&
            matchedActivity.opmerkingen !== ''
          ) {
            activityToUpdate.opmerkingen = matchedActivity.opmerkingen;
          }

          activitiesToUpdate.push(activityToUpdate);
          existingActivityIds.add(matchedActivity.id);
        } else {
          // Insert new activity
          activitiesToInsert.push(newActivity);
        }
      });

      // Delete system-generated activities that no longer exist
      const activitiesToDelete = existingActivities.filter(
        (existing: any) => !existingActivityIds.has(existing.id),
      );

      if (activitiesToDelete.length > 0) {
        const deleteIds = activitiesToDelete.map((a: any) => a.id);
        const { error: deleteError } = await supabaseAdmin
          .from('activiteiten')
          .delete()
          .in('id', deleteIds);

        if (deleteError) {
          console.error('Error deleting obsolete activities:', deleteError);
        }
      }

      // Update existing activities
      for (const activityToUpdate of activitiesToUpdate) {
        const { id, ...updateData } = activityToUpdate;
        const { error: updateError } = await supabaseAdmin
          .from('activiteiten')
          .update(updateData)
          .eq('id', id);

        if (updateError) {
          console.error('Error updating activity:', updateError);
        }
      }

      // Insert new activities
      let insertedActivities: any[] = [];
      if (activitiesToInsert.length > 0) {
        const { data, error: insertError } = await supabaseAdmin
          .from('activiteiten')
          .insert(activitiesToInsert)
          .select();

        if (insertError) {
          console.error('Error inserting new activities:', insertError);
          return NextResponse.json({ error: 'Failed to create activities' }, { status: 500 });
        }

        insertedActivities = data || [];
      }

      // Fetch all updated activities
      const { data: allActivities, error: fetchError } = await supabaseAdmin
        .from('activiteiten')
        .select('*')
        .eq('reis_id', tripId)
        .in('id', [...activitiesToUpdate.map((a) => a.id), ...insertedActivities.map((a) => a.id)]);

      if (fetchError) {
        console.error('Error fetching updated activities:', fetchError);
        return NextResponse.json({ error: 'Failed to fetch updated activities' }, { status: 500 });
      }

      return NextResponse.json({
        success: true,
        activities: allActivities || [],
        message: 'Systeem-activiteiten succesvol bijgewerkt',
      });
    }

    // Insert new activities (if not overwriting)
    const { data: insertedActivities, error: insertError } = await supabaseAdmin
      .from('activiteiten')
      .insert(activities)
      .select();

    if (insertError) {
      console.error('Error inserting activities:', insertError);
      return NextResponse.json({ error: 'Failed to create activities' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      activities: insertedActivities,
      message: 'Systeem-activiteiten succesvol bijgewerkt',
    });
  } catch (error) {
    console.error('Error in schedule generation:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> },
) {
  try {
    const { tripId } = await params;

    // Get all activities for this trip, ordered by date and time
    const { data: activities, error } = await supabaseAdmin
      .from('activiteiten')
      .select('*')
      .eq('reis_id', tripId)
      .order('datum', { ascending: true })
      .order('tijd', { ascending: true });

    if (error) {
      console.error('Error fetching activities:', error);
      return NextResponse.json({ error: 'Failed to fetch activities' }, { status: 500 });
    }

    return NextResponse.json({ activities });
  } catch (error) {
    console.error('Error fetching schedule:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// Helper function to determine activity type based on naam and omschrijving
function determineActivityType(naam: string, omschrijving: string): string {
  const text = (naam + ' ' + omschrijving).toLowerCase();

  // 1. Vluchten
  if (text.includes('vlucht')) {
    return 'Vlucht';
  }

  // 2. Transport (Bus/Trein)
  if (
    text.includes('busreis') ||
    text.includes('treinreis') ||
    text.includes('transfer') ||
    text.includes('vervoer')
  ) {
    return 'Transport';
  }

  // 3. Verblijf (Inchecken/Uitchecken)
  if (text.includes('inchecken') || text.includes('uitchecken') || text.includes('hotel')) {
    return 'Verblijf';
  }

  // 4. Default fallback
  return 'Actie';
}

function generateActivitiesFromTripData(trip: any) {
  console.log('Generating activities from trip data:', {
    tripId: trip.id,
    accommodations: trip.accommodations,
    flights: trip.flights,
    transport: trip.transport,
  });

  const activities: any[] = [];
  const startDate = dayjs(trip.startdatum);
  const endDate = dayjs(trip.einddatum);

  // Helper function to add is_manual: false and determine activity_type for all generated activities
  const addActivity = (activityData: any) => {
    const activity = { ...activityData };

    // Determine activity_type based on naam and omschrijving
    activity.activity_type = determineActivityType(
      activity.naam || '',
      activity.omschrijving || '',
    );

    // Try to add is_manual field, but don't fail if it doesn't exist
    try {
      activity.is_manual = false;
    } catch (error) {
      // Field doesn't exist yet, continue without it
    }

    activities.push(activity);
  };

  // Sort accommodations by check-in date
  const sortedAccommodations =
    trip.accommodations?.sort(
      (a: any, b: any) => new Date(a.check_in_date).getTime() - new Date(b.check_in_date).getTime(),
    ) || [];

  // Sort flights by type and leg_order
  const heenvluchtSegments =
    trip.flights
      ?.filter((f: any) => f.flight_type === 'heen')
      .sort((a: any, b: any) => (a.leg_order || 1) - (b.leg_order || 1)) || [];

  const terugvluchtSegments =
    trip.flights
      ?.filter((f: any) => f.flight_type === 'terug')
      .sort((a: any, b: any) => (a.leg_order || 1) - (b.leg_order || 1)) || [];

  // Sort transport by date
  const sortedTransport =
    trip.transport?.sort(
      (a: any, b: any) =>
        new Date(a.transport_date).getTime() - new Date(b.transport_date).getTime(),
    ) || [];

  // 1. Heenvlucht segments - Create activity for each segment
  heenvluchtSegments.forEach((segment: any, index: number) => {
    // Determine activity name based on segment position
    let activityName = 'Heenvlucht';
    if (heenvluchtSegments.length > 1) {
      if (index === 0) {
        activityName = 'Heenvlucht';
      } else {
        // Extract city name from arrival airport (e.g., "Istanbul - Airport" -> "Istanbul")
        const arrivalCity =
          segment.arrival_airport?.split(' - ')[0] || segment.arrival_airport || 'Tussenstop';
        activityName = `Vlucht naar ${arrivalCity}`;
      }
    }

    // Use startDate for all heenvlucht segments (database doesn't have flight_date per segment)
    // For multi-leg flights, all segments typically happen on the same day (startdatum)
    // If a segment arrives the next day, the date would need to be calculated based on departure time
    // For now, we use startDate for simplicity
    const segmentDate = startDate.format('YYYY-MM-DD');

    addActivity({
      reis_id: trip.id,
      datum: segmentDate,
      tijd: segment.departure_time,
      naam: activityName,
      omschrijving: `Vlucht ${segment.flight_number || 'N/A'} met ${segment.airline || 'N/A'} van ${segment.departure_airport || 'N/A'} naar ${segment.arrival_airport || 'N/A'}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null,
    });
  });

  // 2. Transport van luchthaven naar eerste accommodatie
  if (sortedAccommodations.length > 0) {
    const firstAccommodation = sortedAccommodations[0];

    // Look for transport from airport to first accommodation
    // Transport date should match either:
    // - The startDate (heenvlucht arrival date), OR
    // - The check_in_date of the first accommodation
    const heenvluchtArrivalDate = startDate;

    const transportsFromAirport = sortedTransport.filter((t: any) => {
      const transportDate = dayjs(t.transport_date);
      const checkInDate = dayjs(firstAccommodation.check_in_date);

      // Match if transport date is same as heenvlucht arrival date or check-in date
      return (
        transportDate.isSame(heenvluchtArrivalDate, 'day') ||
        transportDate.isSame(checkInDate, 'day')
      );
    });

    if (transportsFromAirport.length > 0) {
      // Sorteer op tijd voor correcte volgorde
      transportsFromAirport.sort((a: any, b: any) =>
        a.transport_time.localeCompare(b.transport_time),
      );

      // Maak voor elk transport een activiteit
      transportsFromAirport.forEach((transport: any) => {
        addActivity({
          reis_id: trip.id,
          datum: transport.transport_date,
          tijd: transport.transport_time,
          // Gebruik route_name uit database (bijv. "Airport > Hotel Stad 1")
          naam: transport.route_name || `Reis van luchthaven naar ${firstAccommodation.city}`,
          omschrijving: `${transport.transport_type}reis van de luchthaven naar ${firstAccommodation.city}. ${transport.route_name ? `Route: ${transport.route_name}. ` : ''}Houd de app in de gaten voor verdere instructies van je begeleider.`,
          opmerkingen: null,
        });
      });
    }
  }

  // 3. Inchecken eerste accommodatie
  if (sortedAccommodations.length > 0) {
    const firstAccommodation = sortedAccommodations[0];
    console.log('First accommodation data:', {
      city: firstAccommodation.city,
      check_in_date: firstAccommodation.check_in_date,
      check_in_time: firstAccommodation.check_in_time,
      hotel_name: firstAccommodation.hotel_name,
    });
    console.log('All accommodations data:', sortedAccommodations);
    addActivity({
      reis_id: trip.id,
      datum: firstAccommodation.check_in_date,
      tijd: firstAccommodation.check_in_time || '14:00', // Use actual check-in time or default
      naam: `Inchecken hotel ${firstAccommodation.city}`,
      omschrijving: `Inchecken in ${firstAccommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null,
    });
  }

  // 4. Uitchecken eerste accommodatie en transport naar tweede accommodatie
  if (sortedAccommodations.length > 1) {
    const firstAccommodation = sortedAccommodations[0];
    const secondAccommodation = sortedAccommodations[1];

    // Uitchecken eerste accommodatie
    addActivity({
      reis_id: trip.id,
      datum: firstAccommodation.check_out_date,
      tijd: firstAccommodation.check_out_time || '13:00', // Use actual check-out time or default
      naam: `Uitchecken hotel ${firstAccommodation.city}`,
      omschrijving: `Uitchecken uit ${firstAccommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null,
    });

    // Transport tussen accommodaties - Zoek ALLE transporten op de uitcheck-dag
    const transportsOnCheckoutDay = sortedTransport.filter((t: any) =>
      dayjs(t.transport_date).isSame(dayjs(firstAccommodation.check_out_date), 'day'),
    );

    if (transportsOnCheckoutDay.length > 0) {
      // Sorteer op tijd voor correcte volgorde
      transportsOnCheckoutDay.sort((a: any, b: any) =>
        a.transport_time.localeCompare(b.transport_time),
      );

      // Maak voor elk transport een activiteit
      transportsOnCheckoutDay.forEach((transport: any) => {
        addActivity({
          reis_id: trip.id,
          datum: transport.transport_date,
          tijd: transport.transport_time,
          // Gebruik route_name uit database (bijv. "Hotel Stad 1 > Station Stad 1" of "Station Stad 1 > Station Stad 2")
          naam:
            transport.route_name ||
            `Reis van ${firstAccommodation.city} naar ${secondAccommodation.city}`,
          omschrijving: `${transport.transport_type}reis. ${transport.route_name ? `Route: ${transport.route_name}. ` : ''}Houd de app in de gaten voor verdere instructies van je begeleider.`,
          opmerkingen: null,
        });
      });
    }

    // Inchecken tweede accommodatie
    addActivity({
      reis_id: trip.id,
      datum: secondAccommodation.check_in_date,
      tijd: secondAccommodation.check_in_time || '18:30', // Use actual check-in time or default
      naam: `Inchecken hotel ${secondAccommodation.city}`,
      omschrijving: `Inchecken in ${secondAccommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null,
    });

    // 5. Uitchecken tweede accommodatie en transport naar luchthaven
    addActivity({
      reis_id: trip.id,
      datum: secondAccommodation.check_out_date,
      tijd: secondAccommodation.check_out_time || '21:45', // Use actual check-out time or default
      naam: `Uitchecken hotel ${secondAccommodation.city}`,
      omschrijving: `Uitchecken uit ${secondAccommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null,
    });

    // Transport naar luchthaven - Zoek ALLE transporten op de uitcheck-dag
    const transportsToAirport = sortedTransport.filter((t: any) =>
      dayjs(t.transport_date).isSame(dayjs(secondAccommodation.check_out_date), 'day'),
    );

    if (transportsToAirport.length > 0) {
      // Sorteer op tijd voor correcte volgorde
      transportsToAirport.sort((a: any, b: any) =>
        a.transport_time.localeCompare(b.transport_time),
      );

      // Maak voor elk transport een activiteit
      transportsToAirport.forEach((transport: any) => {
        addActivity({
          reis_id: trip.id,
          datum: transport.transport_date,
          tijd: transport.transport_time,
          // Gebruik route_name uit database (bijv. "Hotel Stad 2 > Airport")
          naam: transport.route_name || `Reis naar luchthaven ${secondAccommodation.city}`,
          omschrijving: `${transport.transport_type}reis naar Prince Mohammad Bin Abdulaziz Airport. ${transport.route_name ? `Route: ${transport.route_name}. ` : ''}Houd de app in de gaten voor verdere instructies van je begeleider.`,
          opmerkingen: null,
        });
      });
    }
  } else if (sortedAccommodations.length === 1) {
    // Only one accommodation - uitchecken and transport to airport
    const accommodation = sortedAccommodations[0];

    addActivity({
      reis_id: trip.id,
      datum: accommodation.check_out_date,
      tijd: accommodation.check_out_time || '21:45', // Use actual check-out time or default
      naam: `Uitchecken hotel ${accommodation.city}`,
      omschrijving: `Uitchecken uit ${accommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null,
    });

    // Transport naar luchthaven - Zoek ALLE transporten op de uitcheck-dag
    const transportsToAirport = sortedTransport.filter((t: any) =>
      dayjs(t.transport_date).isSame(dayjs(accommodation.check_out_date), 'day'),
    );

    if (transportsToAirport.length > 0) {
      // Sorteer op tijd voor correcte volgorde
      transportsToAirport.sort((a: any, b: any) =>
        a.transport_time.localeCompare(b.transport_time),
      );

      // Maak voor elk transport een activiteit
      transportsToAirport.forEach((transport: any) => {
        addActivity({
          reis_id: trip.id,
          datum: transport.transport_date,
          tijd: transport.transport_time,
          // Gebruik route_name uit database (bijv. "Hotel Stad 1 > Airport")
          naam: transport.route_name || `Reis naar luchthaven ${accommodation.city}`,
          omschrijving: `${transport.transport_type}reis naar Prince Mohammad Bin Abdulaziz Airport. ${transport.route_name ? `Route: ${transport.route_name}. ` : ''}Houd de app in de gaten voor verdere instructies van je begeleider.`,
          opmerkingen: null,
        });
      });
    }
  }

  // 6. Terugvlucht segments - Create activity for each segment
  terugvluchtSegments.forEach((segment: any, index: number) => {
    // Determine activity name based on segment position
    let activityName = 'Terugvlucht';
    if (terugvluchtSegments.length > 1) {
      if (index === 0) {
        activityName = 'Terugvlucht';
      } else {
        // Extract city name from arrival airport (e.g., "Istanbul - Airport" -> "Istanbul")
        const arrivalCity =
          segment.arrival_airport?.split(' - ')[0] || segment.arrival_airport || 'Tussenstop';
        activityName = `Vlucht naar ${arrivalCity}`;
      }
    }

    // Use endDate for all terugvlucht segments (database doesn't have flight_date per segment)
    // For multi-leg flights, all segments typically happen on the same day (einddatum)
    // If a segment arrives the next day, the date would need to be calculated based on departure time
    // For now, we use endDate for simplicity
    const segmentDate = endDate.format('YYYY-MM-DD');

    addActivity({
      reis_id: trip.id,
      datum: segmentDate,
      tijd: segment.departure_time,
      naam: activityName,
      omschrijving: `Vlucht ${segment.flight_number || 'N/A'} met ${segment.airline || 'N/A'} van ${segment.departure_airport || 'N/A'} naar ${segment.arrival_airport || 'N/A'}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null,
    });
  });

  return activities;
}
