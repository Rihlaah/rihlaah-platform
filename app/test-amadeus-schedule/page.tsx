'use client'

import { useState } from 'react'

interface FlightData {
  airline: string
  flightCode: string
  departureAirport: string
  departureTime: string
  arrivalAirport: string
  arrivalTime: string
  flightStatus: string
}

export default function TestAmadeusSchedulePage() {
  const [flightNumber, setFlightNumber] = useState('')
  const [date, setDate] = useState('')
  const [clientId, setClientId] = useState('')
  const [clientSecret, setClientSecret] = useState('')
  const [loading, setLoading] = useState(false)
  const [flightData, setFlightData] = useState<FlightData | null>(null)
  const [error, setError] = useState('')

  const getAmadeusToken = async () => {
    // Use environment variables if available, otherwise use form inputs
    const apiClientId = process.env.NEXT_PUBLIC_AMADEUS_CLIENT_ID || clientId
    const apiClientSecret = process.env.NEXT_PUBLIC_AMADEUS_CLIENT_SECRET || clientSecret

    if (!apiClientId || !apiClientSecret) {
      throw new Error('Amadeus API credentials niet gevonden. Vul de credentials in of voeg ze toe aan .env.local')
    }

    const response = await fetch('https://test.api.amadeus.com/v1/security/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: apiClientId,
        client_secret: apiClientSecret,
      }),
    })

    if (!response.ok) {
      throw new Error(`Token request failed: ${response.status} ${response.statusText}`)
    }

    const data = await response.json()
    return data.access_token
  }

  const fetchFlightData = async () => {
    if (!flightNumber || !date) {
      setError('Vul zowel vluchtnummer als datum in')
      return
    }

    setLoading(true)
    setError('')
    setFlightData(null)

    try {
      console.log('Fetching flight data for:', { flightNumber, date })

      // Only use Amadeus API
      console.log('Using Amadeus API...')
      
      // Extract carrier code and flight number using regex
      const match = flightNumber.trim().toUpperCase().match(/^([A-Z]{2})(\d{1,4}[A-Z]?)$/)
      const carrierCode = match ? match[1] : ""
      const flightNum = match ? match[2] : ""

      if (!carrierCode || !flightNum) {
        throw new Error('Ongeldig vluchtnummer formaat. Gebruik formaat zoals SV216 of KL601')
      }

      // Get access token
      const token = await getAmadeusToken()
      console.log('Token received successfully')

      // Fetch flight schedule
      const apiUrl = `https://test.api.amadeus.com/v2/schedule/flights?carrierCode=${carrierCode}&flightNumber=${flightNum}&scheduledDepartureDate=${date}`
      console.log('API URL:', apiUrl)

      const response = await fetch(apiUrl, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      })

      console.log('API response status:', response.status, response.statusText)

      if (!response.ok) {
        const errorText = await response.text()
        console.error('API error response:', errorText)
        throw new Error(`Amadeus API request failed: ${response.status} ${response.statusText}`)
      }

      const data = await response.json()
      console.log('Amadeus raw response:', JSON.stringify(data, null, 2))

      // Check if we have data using optional chaining
      const flight = data?.data?.[0]
      if (!flight) {
        console.log('No flight data found in response')
        throw new Error('Geen vlucht gevonden voor de opgegeven gegevens')
      }

      console.log('Found flight data:', flight)
      
      // Airlines mapping
      const airlines: Record<string, string> = {
        KL: "KLM Royal Dutch Airlines",
        SV: "Saudia",
        QR: "Qatar Airways",
        EK: "Emirates",
        XY: "flynas",
        HV: "Transavia",
        TK: "Turkish Airlines",
        LH: "Lufthansa",
        BA: "British Airways",
        AF: "Air France"
      }

      // Extract data from Amadeus response - NEW STRUCTURE
      const flightDesignator = flight.flightDesignator ?? {}
      const flightPoints = flight.flightPoints ?? []
      
      // Find departure and arrival points
      const departurePoint = flightPoints.find((point: any) => point.departure?.timings)
      const arrivalPoint = flightPoints.find((point: any) => point.arrival?.timings)
      
      console.log('Flight designator:', flightDesignator)
      console.log('Flight points:', flightPoints)
      console.log('Departure point:', departurePoint)
      console.log('Arrival point:', arrivalPoint)

      // Extract times from timings array
      const departureTime = departurePoint?.departure?.timings?.[0]?.value ?? ""
      const arrivalTime = arrivalPoint?.arrival?.timings?.[0]?.value ?? ""

      console.log('Departure time:', departureTime)
      console.log('Arrival time:', arrivalTime)

      // Extract time portion (HH:MM) from ISO string - keep local timezone
      const formatTime = (timeString: string) => {
        if (!timeString) return "Onbekend"
        try {
          // Extract time directly from ISO string to preserve local timezone
          // Format: "2025-10-25T08:30+03:00" -> "08:30"
          const timeMatch = timeString.match(/T(\d{2}:\d{2})/)
          return timeMatch ? timeMatch[1] : timeString.substring(11, 16)
        } catch {
          return timeString.substring(11, 16) // Fallback to substring
        }
      }

      console.log('Departure iataCode:', departurePoint?.iataCode)
      console.log('Arrival iataCode:', arrivalPoint?.iataCode)

      const formattedData: FlightData = {
        airline: airlines[carrierCode] ?? carrierCode ?? "Onbekend",
        flightCode: `${carrierCode}${flightNum}` || flightNumber,
        departureAirport: departurePoint?.iataCode ?? "Onbekend",
        departureTime: formatTime(departureTime),
        arrivalAirport: arrivalPoint?.iataCode ?? "Onbekend", 
        arrivalTime: formatTime(arrivalTime),
        flightStatus: "scheduled" // This endpoint usually doesn't provide realtime status
      }

      console.log('Formatted data:', formattedData)

      setFlightData(formattedData)
    } catch (err) {
      console.error('Error fetching flight data:', err)
      setError(err instanceof Error ? err.message : 'Er is een fout opgetreden bij het ophalen van de vluchtgegevens')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-2xl mx-auto px-4">
        <div className="bg-white rounded-lg shadow-md p-6">
          <h1 className="text-2xl font-bold text-gray-900 mb-6">
            Amadeus Flight Schedule API Test
          </h1>

          {/* API Credentials */}
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-6">
            <h3 className="text-sm font-semibold text-yellow-900 mb-3">
              Amadeus API Credentials
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Client ID
                </label>
                <input
                  type="text"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder="Amadeus Client ID"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Client Secret
                </label>
                <input
                  type="password"
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                  placeholder="Amadeus Client Secret"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>
          </div>

          {/* Input Form */}
          <div className="space-y-4 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Vluchtnummer
              </label>
              <input
                type="text"
                value={flightNumber}
                onChange={(e) => setFlightNumber(e.target.value.toUpperCase())}
                placeholder="Bijv. KL601"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Datum
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <button
              onClick={fetchFlightData}
              disabled={loading || !flightNumber || !date || (!clientId && !process.env.NEXT_PUBLIC_AMADEUS_CLIENT_ID) || (!clientSecret && !process.env.NEXT_PUBLIC_AMADEUS_CLIENT_SECRET)}
              className="w-full bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? 'Ophalen...' : 'Ophalen'}
            </button>
          </div>

          {/* Loading Indicator */}
          {loading && (
            <div className="text-center py-4">
              <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              <p className="mt-2 text-gray-600">Vluchtgegevens ophalen...</p>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
              <p className="text-red-800">{error}</p>
            </div>
          )}

          {/* Flight Data Display */}
          {flightData && (
            <div className="bg-gray-50 rounded-lg p-4">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">
                Vluchtgegevens
              </h2>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Airline:</span>
                  <span className="text-gray-900">{flightData.airline}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Vluchtcode:</span>
                  <span className="text-gray-900">{flightData.flightCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Vertrek luchthaven:</span>
                  <span className="text-gray-900">{flightData.departureAirport}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Vertrektijd:</span>
                  <span className="text-gray-900">{flightData.departureTime}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Aankomst luchthaven:</span>
                  <span className="text-gray-900">{flightData.arrivalAirport}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Aankomsttijd:</span>
                  <span className="text-gray-900">{flightData.arrivalTime}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-medium text-gray-700">Vluchtstatus:</span>
                  <span className="text-gray-900">{flightData.flightStatus}</span>
                </div>
              </div>
            </div>
          )}

          {/* Instructions */}
          <div className="mt-8 bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h3 className="text-sm font-semibold text-blue-900 mb-2">
              Instructies:
            </h3>
            <ul className="text-sm text-blue-800 space-y-1">
              <li>• <strong>Alleen Amadeus API:</strong> Deze pagina gebruikt uitsluitend de Amadeus Flight Schedule API</li>
              <li>• Vul een vluchtnummer in (bijv. SV216, KL601)</li>
              <li>• Selecteer een datum</li>
              <li>• Vul Amadeus Client ID en Client Secret in</li>
              <li>• Klik op "Ophalen" om de vluchtgegevens te verkrijgen</li>
              <li>• Alternatief: voeg NEXT_PUBLIC_AMADEUS_CLIENT_ID en NEXT_PUBLIC_AMADEUS_CLIENT_SECRET toe aan .env.local</li>
              <li>• <strong>Let op:</strong> Je Amadeus account moet toegang hebben tot de Flight Schedule API</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
