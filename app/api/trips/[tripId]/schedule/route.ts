import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdminClient'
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
    const { overwrite } = await request.json()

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

    // Check if activities already exist
    const { data: existingActivities, error: activitiesError } = await supabaseAdmin
      .from('activiteiten')
      .select('id')
      .eq('reis_id', tripId)

    if (activitiesError) {
      console.error('Error checking existing activities:', activitiesError)
      return NextResponse.json({ error: 'Database error' }, { status: 500 })
    }

    // If activities exist and not overwriting, return conflict
    if (existingActivities && existingActivities.length > 0 && !overwrite) {
      return NextResponse.json({ 
        error: 'Activities already exist',
        hasExistingActivities: true 
      }, { status: 409 })
    }

    // Delete existing activities if overwriting
    if (overwrite && existingActivities && existingActivities.length > 0) {
      const { error: deleteError } = await supabaseAdmin
        .from('activiteiten')
        .delete()
        .eq('reis_id', tripId)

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
      message: 'Reisschema succesvol aangemaakt'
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
    activities.push({
      reis_id: trip.id,
      datum: startDate.format('YYYY-MM-DD'),
      tijd: heenvlucht.departure_time,
      naam: 'Heenvlucht',
      omschrijving: `Vlucht van ${heenvlucht.departure_airport} naar ${heenvlucht.arrival_airport} met ${heenvlucht.airline} ${heenvlucht.flight_number}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null
    })
  }

  // 2. Inchecken eerste accommodatie
  if (sortedAccommodations.length > 0) {
    const firstAccommodation = sortedAccommodations[0]
    console.log('First accommodation data:', {
      city: firstAccommodation.city,
      check_in_date: firstAccommodation.check_in_date,
      check_in_time: firstAccommodation.check_in_time,
      hotel_name: firstAccommodation.hotel_name
    })
    console.log('All accommodations data:', sortedAccommodations)
    activities.push({
      reis_id: trip.id,
      datum: firstAccommodation.check_in_date,
      tijd: firstAccommodation.check_in_time || '14:00', // Use actual check-in time or default
      naam: `Inchecken hotel ${firstAccommodation.city}`,
      omschrijving: `Inchecken in ${firstAccommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null
    })
  }

  // 3. Uitchecken eerste accommodatie en transport naar tweede accommodatie
  if (sortedAccommodations.length > 1) {
    const firstAccommodation = sortedAccommodations[0]
    const secondAccommodation = sortedAccommodations[1]
    
    // Uitchecken eerste accommodatie
    activities.push({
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
      activities.push({
        reis_id: trip.id,
        datum: transportBetweenAccommodations.transport_date,
        tijd: transportBetweenAccommodations.transport_time,
        naam: `Reis van ${firstAccommodation.city} naar ${secondAccommodation.city}`,
        omschrijving: `${transportBetweenAccommodations.transport_type}reis van ${firstAccommodation.city} naar ${secondAccommodation.city}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
        opmerkingen: null
      })
    }

    // Inchecken tweede accommodatie
    activities.push({
      reis_id: trip.id,
      datum: secondAccommodation.check_in_date,
      tijd: secondAccommodation.check_in_time || '18:30', // Use actual check-in time or default
      naam: `Inchecken hotel ${secondAccommodation.city}`,
      omschrijving: `Inchecken in ${secondAccommodation.hotel_name}. Houd de app in de gaten voor verdere instructies van je begeleider.`,
      opmerkingen: null
    })

    // 4. Uitchecken tweede accommodatie en transport naar luchthaven
    activities.push({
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
      activities.push({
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
    
    activities.push({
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
      activities.push({
        reis_id: trip.id,
        datum: transportToAirport.transport_date,
        tijd: transportToAirport.transport_time,
        naam: `Reis naar luchthaven ${accommodation.city}`,
        omschrijving: `${transportToAirport.transport_type}reis naar Prince Mohammad Bin Abdulaziz Airport. Houd de app in de gaten voor verdere instructies van je begeleider.`,
        opmerkingen: null
      })
    }
  }

  // 5. Terugvlucht (if exists)
  if (terugvlucht) {
    activities.push({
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
