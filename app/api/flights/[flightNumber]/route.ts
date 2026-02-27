import { NextResponse } from 'next/server';

import type { NextRequest} from 'next/server';

// Helper function to convert DD-MM-YYYY to YYYY-MM-DD
function convertDateToYYYYMMDD(dateString: string | null): string | null {
  if (!dateString) {return null;}

  // Check if it's already YYYY-MM-DD
  if (dateString.match(/^\d{4}-\d{2}-\d{2}$/)) {
    return dateString;
  }

  // Assume DD-MM-YYYY and convert
  const parts = dateString.split('-');
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }

  return dateString; // Return as is if not a recognized format
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ flightNumber: string }> },
) {
  try {
    const { searchParams } = new URL(request.url);
    const direction = searchParams.get('direction') || 'heen';
    const rawDate = searchParams.get('date');
    const date = convertDateToYYYYMMDD(rawDate);

    const resolvedParams = await params;
    const flightNumber = resolvedParams.flightNumber.toUpperCase();

    console.log(
      `Fetching flight data for: ${flightNumber}, direction: ${direction}, rawDate: ${rawDate}, convertedDate: ${date}`,
    );

    if (!flightNumber || !date) {
      return NextResponse.json({ error: 'Vul zowel vluchtnummer als datum in' }, { status: 400 });
    }

    // Only use Amadeus API (exactly like the test page)
    console.log('Using Amadeus API...');

    // Extract carrier code and flight number using regex (exactly like test page)
    const match = flightNumber
      .trim()
      .toUpperCase()
      .match(/^([A-Z]{2})(\d{1,4}[A-Z]?)$/);
    const carrierCode = match ? match[1] : '';
    const flightNum = match ? match[2] : '';

    if (!carrierCode || !flightNum) {
      return NextResponse.json(
        { error: 'Ongeldig vluchtnummer formaat. Gebruik formaat zoals SV216 of KL601' },
        { status: 400 },
      );
    }

    // Get access token (exactly like test page)
    const token = await getAmadeusToken();
    console.log('Token received successfully');

    // Fetch flight schedule (exactly like test page)
    const apiUrl = `https://test.api.amadeus.com/v2/schedule/flights?carrierCode=${carrierCode}&flightNumber=${flightNum}&scheduledDepartureDate=${date}`;
    console.log('API URL:', apiUrl);

    const response = await fetch(apiUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });

    console.log('API response status:', response.status, response.statusText);

    if (!response.ok) {
      const errorText = await response.text();
      console.error('API error response:', errorText);
      return NextResponse.json(
        { error: `Amadeus API request failed: ${response.status} ${response.statusText}` },
        { status: response.status },
      );
    }

    const data = await response.json();
    console.log('Amadeus raw response:', JSON.stringify(data, null, 2));

    // Check if we have data using optional chaining (exactly like test page)
    const flight = data?.data?.[0];
    if (!flight) {
      console.log('No flight data found in response');
      return NextResponse.json(
        { error: 'Geen vlucht gevonden voor de opgegeven gegevens' },
        { status: 404 },
      );
    }

    console.log('Found flight data:', flight);

    // Airlines mapping (exactly like test page)
    const airlines: Record<string, string> = {
      KL: 'KLM Royal Dutch Airlines',
      SV: 'Saudia',
      QR: 'Qatar Airways',
      EK: 'Emirates',
      XY: 'flynas',
      HV: 'Transavia',
      TK: 'Turkish Airlines',
      LH: 'Lufthansa',
      BA: 'British Airways',
      AF: 'Air France',
    };

    // Extract data from Amadeus response - NEW STRUCTURE (exactly like test page)
    const flightDesignator = flight.flightDesignator ?? {};
    const flightPoints = flight.flightPoints ?? [];

    // Find departure and arrival points
    const departurePoint = flightPoints.find((point: any) => point.departure?.timings);
    const arrivalPoint = flightPoints.find((point: any) => point.arrival?.timings);

    console.log('Flight designator:', flightDesignator);
    console.log('Flight points:', flightPoints);
    console.log('Departure point:', departurePoint);
    console.log('Arrival point:', arrivalPoint);

    // Extract times from timings array
    const departureTime = departurePoint?.departure?.timings?.[0]?.value ?? '';
    const arrivalTime = arrivalPoint?.arrival?.timings?.[0]?.value ?? '';

    console.log('Departure time:', departureTime);
    console.log('Arrival time:', arrivalTime);

    // Extract time portion (HH:MM) from ISO string - keep local timezone (exactly like test page)
    const formatTime = (timeString: string) => {
      if (!timeString) {return 'Onbekend';}
      try {
        // Extract time directly from ISO string to preserve local timezone
        // Format: "2025-10-25T08:30+03:00" -> "08:30"
        const timeMatch = timeString.match(/T(\d{2}:\d{2})/);
        return timeMatch ? timeMatch[1] : timeString.substring(11, 16);
      } catch {
        return timeString.substring(11, 16); // Fallback to substring
      }
    };

    console.log('Departure iataCode:', departurePoint?.iataCode);
    console.log('Arrival iataCode:', arrivalPoint?.iataCode);

    // Map IATA codes to full airport names
    const airportMapping: Record<string, string> = {
      AMS: 'Amsterdam - Amsterdam Airport Schiphol',
      JED: 'Jeddah - King Abdulaziz International Airport',
      MED: 'Medina - Prince Mohammad Bin Abdulaziz Airport',
      RUH: 'Riyadh - King Khalid International Airport',
      DMM: 'Dammam - King Fahd International Airport',
      DOH: 'Doha - Hamad International Airport',
      DXB: 'Dubai - Dubai International Airport',
      AUH: 'Abu Dhabi - Abu Dhabi International Airport',
      SHJ: 'Sharjah - Sharjah International Airport',
      KWI: 'Kuwait City - Kuwait International Airport',
      BAH: 'Manama - Bahrain International Airport',
      MCT: 'Muscat - Muscat International Airport',
      CAI: 'Cairo - Cairo International Airport',
      CMN: 'Casablanca - Mohammed V International Airport',
      AMM: 'Amman - Queen Alia International Airport',
      BEY: 'Beirut - Beirut Rafic Hariri International Airport',
      KHI: 'Karachi - Jinnah International Airport',
      LHE: 'Lahore - Allama Iqbal International Airport',
      ISB: 'Islamabad - Islamabad International Airport',
      DAC: 'Dhaka - Hazrat Shahjalal International Airport',
      BOM: 'Mumbai - Chhatrapati Shivaji Maharaj International Airport',
      DEL: 'Delhi - Indira Gandhi International Airport',
      CGK: 'Jakarta - Soekarno-Hatta International Airport',
      KUL: 'Kuala Lumpur - Kuala Lumpur International Airport',
      SIN: 'Singapore - Singapore Changi Airport',
      BKK: 'Bangkok - Suvarnabhumi Airport',
      MNL: 'Manila - Ninoy Aquino International Airport',
      LOS: 'Lagos - Murtala Muhammed International Airport',
      ACC: 'Accra - Kotoka International Airport',
      IST: 'Istanbul - Istanbul Airport',
      SAW: 'Istanbul - Sabiha Gökçen Airport',
      ESB: 'Ankara - Esenboğa Airport',
      LHR: 'London - London Heathrow Airport',
      LGW: 'London - London Gatwick Airport',
      STN: 'London - London Stansted Airport',
      MAN: 'Manchester - Manchester Airport',
      CDG: 'Paris - Charles de Gaulle Airport',
      ORY: 'Paris - Orly Airport',
      FRA: 'Frankfurt - Frankfurt Airport',
      MUC: 'Munich - Munich Airport',
      HAM: 'Hamburg - Hamburg Airport',
      BER: 'Berlin - Berlin Brandenburg Airport',
      DUS: 'Düsseldorf - Düsseldorf Airport',
      CGN: 'Cologne - Cologne Bonn Airport',
      BRU: 'Brussels - Brussels Airport',
      CRL: 'Charleroi - Brussels South Charleroi Airport',
      EIN: 'Eindhoven - Eindhoven Airport',
      RTM: 'Rotterdam - Rotterdam The Hague Airport',
    };

    const formattedData = {
      flight_number: `${carrierCode}${flightNum}` || flightNumber,
      airline: airlines[carrierCode] ?? carrierCode ?? 'Onbekend',
      departure_airport:
        airportMapping[departurePoint?.iataCode || ''] || departurePoint?.iataCode || 'Onbekend',
      departure_time: formatTime(departureTime),
      arrival_airport:
        airportMapping[arrivalPoint?.iataCode || ''] || arrivalPoint?.iataCode || 'Onbekend',
      arrival_time: formatTime(arrivalTime),
      flight_type: 'direct', // Default assumption
      direction,
    };

    console.log('Formatted data:', formattedData);

    return NextResponse.json(formattedData);
  } catch (error) {
    console.error('Error fetching flight data:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

async function getAmadeusToken() {
  try {
    // Use the correct Amadeus credentials from .env.local
    const clientId = process.env.AMADEUS_API_KEY;
    const clientSecret = process.env.AMADEUS_API_SECRET;

    if (!clientId || !clientSecret) {
      throw new Error('Amadeus credentials not configured');
    }

    console.log('Attempting to get Amadeus token...');
    console.log('API Key exists:', !!clientId);
    console.log('API Secret exists:', !!clientSecret);

    const response = await fetch('https://test.api.amadeus.com/v1/security/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret,
      }),
    });

    console.log('Amadeus token response status:', response.status, response.statusText);

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Error response body:', errorText);
      throw new Error(`Failed to get Amadeus token: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    console.log('Amadeus token received successfully');
    return data.access_token;
  } catch (error) {
    console.error('Error getting Amadeus token:', error);
    throw error;
  }
}
