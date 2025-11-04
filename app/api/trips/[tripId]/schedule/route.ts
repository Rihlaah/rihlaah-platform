import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdminClient'
import { tripService } from '@/lib/database'
import dayjs from 'dayjs'
import 'dayjs/locale/nl'

// Set Dutch locale for dayjs
dayjs.locale('nl')

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> }
) {
  try {
    const { tripId } = await params
    
    // Check if trip is archived
    const isArchived = await tripService.isArchived(tripId)
    if (isArchived) {
      return NextResponse.json({ 
        error: 'Cannot modify activities: trip is archived' 
      }, { status: 403 })
    }
    
    const body = await request.json()
    
    // Check if this is a single activity creation or bulk generation
    if (body.datum && body.tijd && body.naam) {
      // Single activity creation
      return await createSingleActivity(tripId, body)
    } else {
      // Bulk generation (existing functionality)
      const { overwrite } = body
      return await generateBulkActivities(tripId, overwrite)
    }
  } catch (error) {
    console.error('Error in schedule POST:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

async function createSingleActivity(tripId: string, activityData: any) {
  try {
    // Validate required fields
    if (!activityData.datum || !activityData.tijd || !activityData.naam) {
      return NextResponse.json({ error: 'Datum, tijd en naam zijn verplicht' }, { status: 400 })
    }

    // Create the activity
    const insertData: any = {
      reis_id: tripId,
      datum: activityData.datum,
      tijd: activityData.tijd,
      naam: activityData.naam,
      omschrijving: activityData.omschrijving || '',
      opmerkingen: activityData.opmerkingen || null
    }
    
    // Try to add is_manual field, but don't fail if it doesn't exist
    try {
      insertData.is_manual = true // Mark as manually created
    } catch (error) {
      // Field doesn't exist yet, continue without it
    }
    
    const { data, error } = await supabaseAdmin
      .from('activiteiten')
      .insert(insertData)
      .select()
      .single()

    if (error) {
      console.error('Error creating activity:', error)
      return NextResponse.json({ error: 'Failed to create activity' }, { status: 500 })
    }

    return NextResponse.json({ 
      success: true, 
      activity: data,
      message: 'Activiteit succesvol aangemaakt'
    })

  } catch (error) {
    console.error('Error in single activity creation:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

async function generateBulkActivities(tripId: string, overwrite: boolean) {
  try {
    // Get trip with all details
    const { data: trip, error: tripError } = await supabaseAdmin
      .from('trips')
      .select(`
        *,
        flights:trip_flights(*),
        accommodations:trip_accommodations(*),
        transport:trip_transport(*)
      `)
      .eq('id', tripId)
      .single()

    if (tripError) {
      console.error('Error fetching trip:', tripError)
      return NextResponse.json({ error: 'Trip not found' }, { status: 404 })
    }

    // Check if system-generated activities already exist
    // First try with is_manual field, fallback to all activities if field doesn't exist
    let existingActivities
    let activitiesError
    
    try {
      const result = await supabaseAdmin
        .from('activiteiten')
        .select('id')
        .eq('reis_id', tripId)
        .eq('is_manual', false) // Only check system-generated activities
      
      existingActivities = result.data
      activitiesError = result.error
    } catch (error) {
      // Fallback: if is_manual field doesn't exist, check all activities
      const result = await supabaseAdmin
        .from('activiteiten')
        .select('id')
        .eq('reis_id', tripId)
      
      existingActivities = result.data
      activitiesError = result.error
    }

    if (activitiesError) {
      console.error('Error checking existing activities:', activitiesError)
      return NextResponse.json({ error: 'Database error' }, { status: 500 })
    }

    // If system activities exist and not overwriting, return conflict
    if (existingActivities && existingActivities.length > 0 && !overwrite) {
      return NextResponse.json({ 
        error: 'System activities already exist',
        hasExistingActivities: true 
      }, { status: 409 })
    }

    // Delete existing system-generated activities if overwriting
    if (overwrite && existingActivities && existingActivities.length > 0) {
      let deleteError
      
      try {
        // Try to delete only system-generated activities
        const result = await supabaseAdmin
          .from('activiteiten')
          .delete()
          .eq('reis_id', tripId)
          .eq('is_manual', false) // Only delete system-generated activities
        
        deleteError = result.error
      } catch (error) {
        // Fallback: if is_manual field doesn't exist, delete all activities
        const result = await supabaseAdmin
          .from('activiteiten')
          .delete()
          .eq('reis_id', tripId)
        
        deleteError = result.error
      }

      if (deleteError) {
        console.error('Error deleting existing activities:', deleteError)
        return NextResponse.json({ error: 'Failed to delete existing activities' }, { status: 500 })
      }
    }

    // Generate activities based on trip data
    const activities = generateActivitiesFromTripData(trip)

    // Insert new activities
    const { data: insertedActivities, error: insertError } = await supabaseAdmin
      .from('activiteiten')
      .insert(activities)
      .select()

    if (insertError) {
      console.error('Error inserting activities:', insertError)
      return NextResponse.json({ error: 'Failed to create activities' }, { status: 500 })
    }

    return NextResponse.json({ 
      success: true, 
      activities: insertedActivities,
      message: 'Systeem-activiteiten succesvol bijgewerkt'
    })

  } catch (error) {
    console.error('Error in schedule generation:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tripId: string }> }
) {
  try {
    const { tripId } = await params

    // Get all activities for this trip, ordered by date and time
    const { data: activities, error } = await supabaseAdmin
      .from('activiteiten')
      .select('*')
      .eq('reis_id', tripId)
      .order('datum', { ascending: true })
      .order('tijd', { ascending: true })

    if (error) {
      console.error('Error fetching activities:', error)
      return NextResponse.json({ error: 'Failed to fetch activities' }, { status: 500 })
    }

    return NextResponse.json({ activities })

  } catch (error) {
    console.error('Error fetching schedule:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

function generateActivitiesFromTripData(trip: any) {
  console.log('Generating activities from trip data:', {
    tripId: trip.id,
    accommodations: trip.accommodations,
    flights: trip.flights,
    transport: trip.transport
  })
  
  const activities: any[] = []
  const startDate = dayjs(trip.startdatum)
  const endDate = dayjs(trip.einddatum)
  
  // Helper function to add is_manual: false to all generated activities
  const addActivity = (activityData: any) => {
    const activity = { ...activityData }
    
    // Try to add is_manual field, but don't fail if it doesn't exist
    try {
      activity.is_manual = false
    } catch (error) {
      // Field doesn't exist yet, continue without it
    }
    
    activities.push(activity)
  }

  // Sort accommodations by check-in date
  const sortedAccommodations = trip.accommodations?.sort((a: any, b: any) => 
    new Date(a.check_in_date).getTime() - new Date(b.check_in_date).getTime()
  ) || []

  // Sort flights by type (heen first, terug last)
  const heenvlucht = trip.flights?.find((f: any) => f.flight_type === 'heen')
  const terugvlucht = trip.flights?.find((f: any) => f.flight_type === 'terug')

  // Sort transport by date
  const sortedTransport = trip.transport?.sort((a: any, b: any) => 
    new Date(a.transport_date).getTime() - new Date(b.transport_date).getTime()
  ) || []

  // 1. Heenvlucht (if exists)
  if (heenvlucht) {
    addActivity({
      reis_id: trip.id,
      datum: startDate.format('YYYY-MM-DD'),
      tijd: heenvlucht.departure_time,
      naam: 'Heenvlucht',
      omschrijving: `Vlucht van ${heenvlucht.departure_airport} naar ${heenvlucht.arrival_airport} met ${heenvlucht.airline} ${heenvlucht.flight_number}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null
    })
  }

  // 2. Transport van luchthaven naar eerste accommodatie
  if (sortedAccommodations.length > 0) {
    const firstAccommodation = sortedAccommodations[0]
    
    // Look for transport from airport to first accommodation
    // Transport date should match either:
    // - The heenvlucht date (startdatum), OR
    // - The check_in_date of the first accommodation
    const transportFromAirport = sortedTransport.find((t: any) => {
      const transportDate = dayjs(t.transport_date)
      const heenvluchtDate = startDate
      const checkInDate = dayjs(firstAccommodation.check_in_date)
      
      // Match if transport date is same as heenvlucht date or check-in date
      return transportDate.isSame(heenvluchtDate) || transportDate.isSame(checkInDate)
    })

    if (transportFromAirport) {
      addActivity({
        reis_id: trip.id,
        datum: transportFromAirport.transport_date,
        tijd: transportFromAirport.transport_time,
        naam: `Reis van luchthaven naar ${firstAccommodation.city}`,
        omschrijving: `${transportFromAirport.transport_type}reis van de luchthaven naar ${firstAccommodation.city}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
        opmerkingen: null
      })
    }
  }

  // 3. Inchecken eerste accommodatie
  if (sortedAccommodations.length > 0) {
    const firstAccommodation = sortedAccommodations[0]
    console.log('First accommodation data:', {
      city: firstAccommodation.city,
      check_in_date: firstAccommodation.check_in_date,
      check_in_time: firstAccommodation.check_in_time,
      hotel_name: firstAccommodation.hotel_name
    })
    console.log('All accommodations data:', sortedAccommodations)
    addActivity({
      reis_id: trip.id,
      datum: firstAccommodation.check_in_date,
      tijd: firstAccommodation.check_in_time || '14:00', // Use actual check-in time or default
      naam: `Inchecken hotel ${firstAccommodation.city}`,
      omschrijving: `Inchecken in ${firstAccommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null
    })
  }

  // 4. Uitchecken eerste accommodatie en transport naar tweede accommodatie
  if (sortedAccommodations.length > 1) {
    const firstAccommodation = sortedAccommodations[0]
    const secondAccommodation = sortedAccommodations[1]
    
    // Uitchecken eerste accommodatie
    addActivity({
      reis_id: trip.id,
      datum: firstAccommodation.check_out_date,
      tijd: firstAccommodation.check_out_time || '13:00', // Use actual check-out time or default
      naam: `Uitchecken hotel ${firstAccommodation.city}`,
      omschrijving: `Uitchecken uit ${firstAccommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null
    })

    // Transport tussen accommodaties
    const transportBetweenAccommodations = sortedTransport.find((t: any) => 
      dayjs(t.transport_date).isSame(dayjs(firstAccommodation.check_out_date))
    )

    if (transportBetweenAccommodations) {
      addActivity({
        reis_id: trip.id,
        datum: transportBetweenAccommodations.transport_date,
        tijd: transportBetweenAccommodations.transport_time,
        naam: `Reis van ${firstAccommodation.city} naar ${secondAccommodation.city}`,
        omschrijving: `${transportBetweenAccommodations.transport_type}reis van ${firstAccommodation.city} naar ${secondAccommodation.city}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
        opmerkingen: null
      })
    }

    // Inchecken tweede accommodatie
    addActivity({
      reis_id: trip.id,
      datum: secondAccommodation.check_in_date,
      tijd: secondAccommodation.check_in_time || '18:30', // Use actual check-in time or default
      naam: `Inchecken hotel ${secondAccommodation.city}`,
      omschrijving: `Inchecken in ${secondAccommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null
    })

    // 5. Uitchecken tweede accommodatie en transport naar luchthaven
    addActivity({
      reis_id: trip.id,
      datum: secondAccommodation.check_out_date,
      tijd: secondAccommodation.check_out_time || '21:45', // Use actual check-out time or default
      naam: `Uitchecken hotel ${secondAccommodation.city}`,
      omschrijving: `Uitchecken uit ${secondAccommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null
    })

    // Transport naar luchthaven
    const transportToAirport = sortedTransport.find((t: any) => 
      dayjs(t.transport_date).isSame(dayjs(secondAccommodation.check_out_date))
    )

    if (transportToAirport) {
      addActivity({
        reis_id: trip.id,
        datum: transportToAirport.transport_date,
        tijd: transportToAirport.transport_time,
        naam: `Reis naar luchthaven ${secondAccommodation.city}`,
        omschrijving: `${transportToAirport.transport_type}reis naar Prince Mohammad Bin Abdulaziz Airport. Houd de app in de gaten voor verdere instructies van je begeleider.`,
        opmerkingen: null
      })
    }
  } else if (sortedAccommodations.length === 1) {
    // Only one accommodation - uitchecken and transport to airport
    const accommodation = sortedAccommodations[0]
    
    addActivity({
      reis_id: trip.id,
      datum: accommodation.check_out_date,
      tijd: accommodation.check_out_time || '21:45', // Use actual check-out time or default
      naam: `Uitchecken hotel ${accommodation.city}`,
      omschrijving: `Uitchecken uit ${accommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null
    })

    // Transport naar luchthaven
    const transportToAirport = sortedTransport.find((t: any) => 
      dayjs(t.transport_date).isSame(dayjs(accommodation.check_out_date))
    )

    if (transportToAirport) {
      addActivity({
        reis_id: trip.id,
        datum: transportToAirport.transport_date,
        tijd: transportToAirport.transport_time,
        naam: `Reis naar luchthaven ${accommodation.city}`,
        omschrijving: `${transportToAirport.transport_type}reis naar Prince Mohammad Bin Abdulaziz Airport. Houd de app in de gaten voor verdere instructies van je begeleider.`,
        opmerkingen: null
      })
    }
  }

  // 6. Terugvlucht (if exists)
  if (terugvlucht) {
    addActivity({
      reis_id: trip.id,
      datum: endDate.format('YYYY-MM-DD'),
      tijd: terugvlucht.departure_time,
      naam: 'Terugvlucht',
      omschrijving: `Vlucht van ${terugvlucht.departure_airport} naar ${terugvlucht.arrival_airport} met ${terugvlucht.airline} ${terugvlucht.flight_number}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null
    })
  }

  return activities
}
