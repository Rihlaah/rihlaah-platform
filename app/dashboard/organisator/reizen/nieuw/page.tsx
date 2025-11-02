'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, tripService, guideService } from '@/lib/database'
import type { TripFormData, Guide } from '@/lib/types'
import { airports, airlines, cities, getHotelsForCity } from '@/lib/travel-data'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'

interface TripCreationData {
  // Step 1: Basic trip info
  reisnaam: string
  startdatum: string
  einddatum: string
  begeleider_id: string
  aantal_steden: number
  
  // Step 2: Cities and hotels
  cities: Array<{
    city: string
    hotel_name: string
    check_in_date: string
    check_out_date: string
    check_in_time: string
    check_out_time: string
  }>
  
  // Step 3: Outbound flight
  heenvlucht: {
    flight_type: string
    flight_number: string
    departure_airport: string
    airline: string
    departure_time: string
    arrival_airport: string
    arrival_time: string
    flight_date: string
  }
  
  // Step 4: Return flight
  terugvlucht: {
    flight_type: string
    flight_number: string
    departure_airport: string
    airline: string
    departure_time: string
    arrival_airport: string
    arrival_time: string
    flight_date: string
  }
  
  // Step 5: Transport
  transport: Array<{
    route_name: string
    transport_type: string
    transport_date: string
    transport_time: string
  }>
}

export default function NieuweReisPage() {
  const [user, setUser] = useState<any>(null)
  const [guides, setGuides] = useState<Guide[]>([])
  const [currentStep, setCurrentStep] = useState(1)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  const [formData, setFormData] = useState<TripCreationData>({
    reisnaam: '',
    startdatum: '',
    einddatum: '',
    begeleider_id: '',
    aantal_steden: 2,
    cities: [
      { city: '', hotel_name: '', check_in_date: '', check_out_date: '', check_in_time: '', check_out_time: '' },
      { city: '', hotel_name: '', check_in_date: '', check_out_date: '', check_in_time: '', check_out_time: '' }
    ],
    heenvlucht: {
      flight_type: '',
      flight_number: '',
      departure_airport: '',
      airline: '',
      departure_time: '',
      arrival_airport: '',
      arrival_time: '',
      flight_date: ''
    },
    terugvlucht: {
      flight_type: '',
      flight_number: '',
      departure_airport: '',
      airline: '',
      departure_time: '',
      arrival_airport: '',
      arrival_time: '',
      flight_date: ''
    },
    transport: [
      { route_name: 'Luchthaven aankomst > Hotel stad 1', transport_type: '', transport_date: '', transport_time: '' },
      { route_name: 'Hotel stad 1 > Hotel stad 2', transport_type: '', transport_date: '', transport_time: '' },
      { route_name: 'Hotel stad 2 > Luchthaven vertrek', transport_type: '', transport_date: '', transport_time: '' }
    ]
  })


  useEffect(() => {
    const getUser = async () => {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        if (!authUser) {
          router.push('/login')
          return
        }

        const userData = await userService.getById(authUser.id)
        if (!userData) {
          router.push('/login')
          return
        }

        setUser(userData)
        
        // Load guides for this organization
        if (userData.organisatie_id) {
          const guidesData = await guideService.getByOrganisatieId(userData.organisatie_id)
          setGuides(guidesData)
        }
      } catch (error) {
        console.error('Error getting user:', error)
        router.push('/login')
      } finally {
        setLoading(false)
      }
    }

    getUser()

  }, [router])


  const handleInputChange = (field: string, value: any) => {
    setFormData(prev => {
      const newData = {
        ...prev,
        [field]: value
      }
      
      // If aantal_steden changes, adjust the cities array
      if (field === 'aantal_steden') {
        const newAantalSteden = value
        const currentCities = prev.cities
        
        if (newAantalSteden > currentCities.length) {
          // Add new empty city objects
          const newCities = [...currentCities]
          for (let i = currentCities.length; i < newAantalSteden; i++) {
            newCities.push({
              city: '',
              hotel_name: '',
              check_in_date: '',
              check_out_date: '',
              check_in_time: '',
              check_out_time: ''
            })
          }
          newData.cities = newCities
        } else if (newAantalSteden < currentCities.length) {
          // Remove excess city objects
          newData.cities = currentCities.slice(0, newAantalSteden)
        }
      }
      
      return newData
    })
  }

  const handleCityChange = (index: number, field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      cities: prev.cities.map((city, i) => 
        i === index ? { ...city, [field]: value } : city
      )
    }))
  }


  const handleFlightChange = (type: 'heen' | 'terug', field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [type === 'heen' ? 'heenvlucht' : 'terugvlucht']: {
        ...prev[type === 'heen' ? 'heenvlucht' : 'terugvlucht'],
        [field]: value
      }
    }))
  }

  // Helper function to convert DD-MM-YYYY to YYYY-MM-DD
  const convertDateToYYYYMMDD = (dateString: string) => {
    if (!dateString) return ''
    // Check if it's already YYYY-MM-DD
    if (dateString.match(/^\d{4}-\d{2}-\d{2}$/)) {
      return dateString
    }
    // Assume DD-MM-YYYY and convert
    const parts = dateString.split('-')
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`
    }
    return dateString // Return as is if not a recognized format
  }

  const fetchFlightData = async (type: 'heen' | 'terug') => {
    const flightData = formData[type === 'heen' ? 'heenvlucht' : 'terugvlucht']
    
    // Get the actual date value (either from flight_date or fallback to startdatum/einddatum)
    const rawDate = flightData.flight_date || (type === 'heen' ? formData.startdatum : formData.einddatum)
    const actualDate = convertDateToYYYYMMDD(rawDate)
    
    console.log('Fetching flight data:', {
      type,
      flight_number: flightData.flight_number,
      flight_date: flightData.flight_date,
      startdatum: formData.startdatum,
      einddatum: formData.einddatum,
      rawDate,
      actualDate
    })
    
    if (!flightData.flight_number || !actualDate) {
      alert('Vul eerst het vluchtnummer en de datum in')
      return
    }

    try {
      const response = await fetch(`/api/flights/${flightData.flight_number}?direction=${type}&date=${actualDate}`)
      if (response.ok) {
        const data = await response.json()
        console.log('Flight data received:', data)
        
        if (data.error) {
          alert(data.error)
          return
        }
        
        setFormData(prev => ({
          ...prev,
          [type === 'heen' ? 'heenvlucht' : 'terugvlucht']: {
            ...prev[type === 'heen' ? 'heenvlucht' : 'terugvlucht'],
            airline: data.airline || '',
            departure_airport: data.departure_airport || '',
            arrival_airport: data.arrival_airport || '',
            departure_time: data.departure_time || '',
            arrival_time: data.arrival_time || '',
            flight_type: data.flight_type === 'direct' ? 'Direct' : 'Met overstap'
          }
        }))
      } else {
        const errorData = await response.json()
        alert(`Fout bij ophalen vluchtgegevens: ${errorData.error || response.statusText}`)
      }
    } catch (error) {
      console.error('Error fetching flight data:', error)
      alert('Er is een fout opgetreden bij het ophalen van de vluchtgegevens.')
    }
  }

  const handleTransportChange = (index: number, field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      transport: prev.transport.map((transport, i) => 
        i === index ? { ...transport, [field]: value } : transport
      )
    }))
  }

  const nextStep = () => {
    if (currentStep < 5) {
      setCurrentStep(currentStep + 1)
    }
  }

  const prevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1)
    }
  }

  const handleSubmit = async () => {
    if (!user?.organisatie_id) return

    try {
      setSaving(true)
      setError(null)

      // Calculate number of days
      const startDate = new Date(formData.startdatum)
      const endDate = new Date(formData.einddatum)
      const aantalDagen = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1

      // Generate unique trip code
      const now = new Date()
      const timestamp = now.getTime().toString().slice(-6) // Last 6 digits of timestamp
      const reiscode = `UMR${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}${timestamp}`

      // Find selected guide name
      const selectedGuide = guides.find(guide => guide.id === formData.begeleider_id)
      const begeleiderNaam = selectedGuide ? `${selectedGuide.voornaam} ${selectedGuide.achternaam}` : null

      // Create basic trip
      const tripData: TripFormData = {
        reisnaam: formData.reisnaam,
        reiscode: reiscode,
        aantal_dagen: aantalDagen,
        status: 'gepland',
        startdatum: formData.startdatum,
        einddatum: formData.einddatum ?? undefined,
        begeleider_id: formData.begeleider_id ?? undefined,
        begeleiders_info: begeleiderNaam ?? undefined,
        aantal_steden: formData.aantal_steden,
        groups_count: 0,
        pelgrims_count: 0
      }

      // Get access token for API call
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No session found')
      }

      // Create trip via secure API route
      const response = await fetch('/api/trips', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          organisatieId: user.organisatie_id,
          formData: tripData
        })
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to create trip')
      }

      const result = await response.json()
      const newTrip = result.trip

      // Create flights
      await tripService.createFlight(newTrip.id, {
        flight_type: 'heen',
        connection_type: formData.heenvlucht.flight_type === 'Direct' ? 'direct' : 'met_overstap',
        airline: formData.heenvlucht.airline,
        flight_number: formData.heenvlucht.flight_number,
        departure_time: formData.heenvlucht.departure_time,
        departure_airport: formData.heenvlucht.departure_airport,
        arrival_airport: formData.heenvlucht.arrival_airport,
        arrival_time: formData.heenvlucht.arrival_time
      })

      await tripService.createFlight(newTrip.id, {
        flight_type: 'terug',
        connection_type: formData.terugvlucht.flight_type === 'Direct' ? 'direct' : 'met_overstap',
        airline: formData.terugvlucht.airline,
        flight_number: formData.terugvlucht.flight_number,
        departure_time: formData.terugvlucht.departure_time,
        departure_airport: formData.terugvlucht.departure_airport,
        arrival_airport: formData.terugvlucht.arrival_airport,
        arrival_time: formData.terugvlucht.arrival_time
      })

      // Create accommodations
      for (const city of formData.cities) {
        if (city.city && city.hotel_name) {
          await tripService.createAccommodation(newTrip.id, {
            city: city.city,
            hotel_name: city.hotel_name,
            check_in_date: city.check_in_date,
            check_out_date: city.check_out_date,
            check_in_time: city.check_in_time,
            check_out_time: city.check_out_time
          })
        }
      }

      // Create transport
      for (const transport of formData.transport) {
        if (transport.transport_type) {
          await tripService.createTransport(newTrip.id, {
            route_name: transport.route_name,
            transport_type: transport.transport_type,
            transport_date: transport.transport_date,
            transport_time: transport.transport_time
          })
        }
      }

      // Redirect to trip details page
      router.push(`/dashboard/organisator/reizen/${newTrip.id}`)

    } catch (error: any) {
      console.error('Error creating trip:', error)
      
      // Check for specific error types
      if (error.message && error.message.includes('duplicate key value violates unique constraint')) {
        setError('Er bestaat al een reis met deze reiscode. Probeer het opnieuw.')
      } else if (error.message && error.message.includes('Database error')) {
        setError(`Database fout: ${error.message}`)
      } else {
        setError('Er is een fout opgetreden bij het aanmaken van de reis. Probeer het opnieuw.')
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="reizen" />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
            <div className="bg-white rounded-lg shadow p-8">
              <div className="h-64 bg-gray-200 rounded"></div>
            </div>
          </div>
        </div>
      </div>
    )
  }


  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="reizen" />
      
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-yellow-400">Nieuwe reis aanmaken</h1>
          <p className="text-lg text-gray-600 mt-2">
            Stap {currentStep} van 5 - {
              currentStep === 1 ? 'Reisgegevens' :
              currentStep === 2 ? 'Heenvlucht' :
              currentStep === 3 ? 'Terugvlucht' :
              currentStep === 4 ? 'Steden en hotels' :
              'Transport'
            }
          </p>
        </div>

        {/* Form Card */}
        <div className="bg-white rounded-lg shadow p-8">
          {error && (
            <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-red-800">{error}</p>
            </div>
          )}

          {/* Step 1: Basic Trip Info */}
          {currentStep === 1 && (
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Reisnaam
                </label>
                <input
                  type="text"
                  value={formData.reisnaam}
                  onChange={(e) => handleInputChange('reisnaam', e.target.value)}
                  className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                  placeholder="Bijv. Umrah december 2025"
                />
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Startdatum
                  </label>
                  <input
                    type="date"
                    value={formData.startdatum}
                    onChange={(e) => handleInputChange('startdatum', e.target.value)}
                    className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Einddatum
                  </label>
                  <input
                    type="date"
                    value={formData.einddatum}
                    onChange={(e) => handleInputChange('einddatum', e.target.value)}
                    className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Begeleider
                  </label>
                  <select
                    value={formData.begeleider_id}
                    onChange={(e) => handleInputChange('begeleider_id', e.target.value)}
                    className="w-full px-3 py-2 border border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="">Selecteer begeleider</option>
                    {guides.map((guide) => (
                      <option key={guide.id} value={guide.id}>
                        {guide.voornaam} {guide.achternaam}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Aantal steden
                  </label>
                  <select
                    value={formData.aantal_steden || 2}
                    onChange={(e) => handleInputChange('aantal_steden', parseInt(e.target.value))}
                    className="w-full px-3 py-2 border border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value={1}>1</option>
                    <option value={2}>2</option>
                    <option value={3}>3</option>
                    <option value={4}>4</option>
                    <option value={5}>5</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Outbound Flight */}
          {currentStep === 2 && (
            <div className="space-y-6">
              <div className="grid grid-cols-3 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Vluchtnummer
                  </label>
                  <input
                    type="text"
                    value={formData.heenvlucht.flight_number}
                    onChange={(e) => handleFlightChange('heen', 'flight_number', e.target.value)}
                    className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                    placeholder="Bijv. SV215"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Datum
                  </label>
                  <input
                    type="date"
                    value={formData.heenvlucht.flight_date || formData.startdatum}
                    onChange={(e) => handleFlightChange('heen', 'flight_date', e.target.value)}
                    className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => fetchFlightData('heen')}
                    className="px-4 py-2 bg-white border-2 border-yellow-400 text-yellow-400 rounded-lg hover:bg-yellow-50 transition-colors font-medium"
                  >
                    Haal op
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Vluchttype
                  </label>
                  <select
                    value={formData.heenvlucht.flight_type}
                    onChange={(e) => handleFlightChange('heen', 'flight_type', e.target.value)}
                    className="w-full px-3 py-2 border border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="">Selecteer vluchttype</option>
                    <option value="Direct">Direct</option>
                    <option value="Met overstap">Met overstap</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Vertrek luchthaven
                  </label>
                  <select
                    value={formData.heenvlucht.departure_airport}
                    onChange={(e) => handleFlightChange('heen', 'departure_airport', e.target.value)}
                    className="w-full px-3 py-2 border border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="">Selecteer luchthaven</option>
                    {airports.map((airport) => (
                      <option key={airport.value} value={airport.value}>
                        {airport.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Aankomst luchthaven
                  </label>
                  <select
                    value={formData.heenvlucht.arrival_airport}
                    onChange={(e) => handleFlightChange('heen', 'arrival_airport', e.target.value)}
                    className="w-full px-3 py-2 border border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="">Selecteer luchthaven</option>
                    {airports.map((airport) => (
                      <option key={airport.value} value={airport.value}>
                        {airport.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Vertrektijd
                  </label>
                  <input
                    type="time"
                    value={formData.heenvlucht.departure_time}
                    onChange={(e) => handleFlightChange('heen', 'departure_time', e.target.value)}
                    className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                    placeholder="uu:mm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Aankomsttijd
                  </label>
                  <input
                    type="time"
                    value={formData.heenvlucht.arrival_time}
                    onChange={(e) => handleFlightChange('heen', 'arrival_time', e.target.value)}
                    className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                    placeholder="uu:mm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Airline
                  </label>
                  <select
                    value={formData.heenvlucht.airline}
                    onChange={(e) => handleFlightChange('heen', 'airline', e.target.value)}
                    className="w-full px-3 py-2 border border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="">Selecteer airline</option>
                    {airlines.map((airline) => (
                      <option key={airline.value} value={airline.value}>
                        {airline.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Return Flight */}
          {currentStep === 3 && (
            <div className="space-y-6">
              <div className="grid grid-cols-3 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Vluchtnummer
                  </label>
                  <input
                    type="text"
                    value={formData.terugvlucht.flight_number}
                    onChange={(e) => handleFlightChange('terug', 'flight_number', e.target.value)}
                    className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                    placeholder="Bijv. SV214"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Datum
                  </label>
                  <input
                    type="date"
                    value={formData.terugvlucht.flight_date || formData.einddatum}
                    onChange={(e) => handleFlightChange('terug', 'flight_date', e.target.value)}
                    className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => fetchFlightData('terug')}
                    className="px-4 py-2 bg-white border-2 border-yellow-400 text-yellow-400 rounded-lg hover:bg-yellow-50 transition-colors font-medium"
                  >
                    Haal op
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Vluchttype
                  </label>
                  <select
                    value={formData.terugvlucht.flight_type}
                    onChange={(e) => handleFlightChange('terug', 'flight_type', e.target.value)}
                    className="w-full px-3 py-2 border border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="">Selecteer vluchttype</option>
                    <option value="Direct">Direct</option>
                    <option value="Met overstap">Met overstap</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Vertrek luchthaven
                  </label>
                  <select
                    value={formData.terugvlucht.departure_airport}
                    onChange={(e) => handleFlightChange('terug', 'departure_airport', e.target.value)}
                    className="w-full px-3 py-2 border border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="">Selecteer luchthaven</option>
                    {airports.map((airport) => (
                      <option key={airport.value} value={airport.value}>
                        {airport.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Aankomst luchthaven
                  </label>
                  <select
                    value={formData.terugvlucht.arrival_airport}
                    onChange={(e) => handleFlightChange('terug', 'arrival_airport', e.target.value)}
                    className="w-full px-3 py-2 border border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="">Selecteer luchthaven</option>
                    {airports.map((airport) => (
                      <option key={airport.value} value={airport.value}>
                        {airport.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Vertrektijd
                  </label>
                  <input
                    type="time"
                    value={formData.terugvlucht.departure_time}
                    onChange={(e) => handleFlightChange('terug', 'departure_time', e.target.value)}
                    className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                    placeholder="uu:mm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Aankomsttijd
                  </label>
                  <input
                    type="time"
                    value={formData.terugvlucht.arrival_time}
                    onChange={(e) => handleFlightChange('terug', 'arrival_time', e.target.value)}
                    className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                    placeholder="uu:mm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Airline
                  </label>
                  <select
                    value={formData.terugvlucht.airline}
                    onChange={(e) => handleFlightChange('terug', 'airline', e.target.value)}
                    className="w-full px-3 py-2 border border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="">Selecteer airline</option>
                    {airlines.map((airline) => (
                      <option key={airline.value} value={airline.value}>
                        {airline.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Step 4: Cities and Hotels */}
          {currentStep === 4 && (
            <div className="space-y-8">
              {formData.cities.slice(0, formData.aantal_steden).map((city, index) => (
                <div key={index} className="border border-gray-200 rounded-lg p-6">
                  <h3 className="text-lg font-semibold text-gray-800 mb-4">Stad {index + 1}</h3>
                  <div className="grid grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Stad
                      </label>
                      <select
                        value={city.city}
                        onChange={(e) => handleCityChange(index, 'city', e.target.value)}
                        className="w-full px-3 py-2 border border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      >
                        <option value="">Selecteer stad</option>
                        {cities.map((cityOption) => (
                          <option key={cityOption.value} value={cityOption.value}>
                            {cityOption.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Hotel
                      </label>
                      <select
                        value={city.hotel_name}
                        onChange={(e) => handleCityChange(index, 'hotel_name', e.target.value)}
                        className="w-full px-3 py-2 border border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      >
                        <option value="">Selecteer hotel</option>
                        {getHotelsForCity(city.city).map((hotel) => (
                          <option key={hotel.value} value={hotel.value}>
                            {hotel.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Check-in
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="date"
                          value={city.check_in_date}
                          onChange={(e) => handleCityChange(index, 'check_in_date', e.target.value)}
                          className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                          placeholder="dd-mm-jjjj"
                        />
                        <input
                          type="time"
                          value={city.check_in_time}
                          onChange={(e) => handleCityChange(index, 'check_in_time', e.target.value)}
                          className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Check-out
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="date"
                          value={city.check_out_date}
                          onChange={(e) => handleCityChange(index, 'check_out_date', e.target.value)}
                          className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                          placeholder="dd-mm-jjjj"
                        />
                        <input
                          type="time"
                          value={city.check_out_time}
                          onChange={(e) => handleCityChange(index, 'check_out_time', e.target.value)}
                          className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Step 5: Transport */}
          {currentStep === 5 && (
            <div className="space-y-8">
              {formData.transport.map((transport, index) => (
                <div key={index} className="border border-gray-200 rounded-lg p-6">
                  <h3 className="text-lg font-semibold text-gray-800 mb-4">{transport.route_name}</h3>
                  <div className="grid grid-cols-3 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Transporttype
                      </label>
                      <select
                        value={transport.transport_type}
                        onChange={(e) => handleTransportChange(index, 'transport_type', e.target.value)}
                        className="w-full px-3 py-2 border border-yellow-400 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      >
                        <option value="">Selecteer transporttype</option>
                        <option value="Bus">Bus</option>
                        <option value="Trein">Trein</option>
                        <option value="Taxi">Taxi</option>
                        <option value="Privé auto">Privé auto</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Datum
                      </label>
                      <input
                        type="date"
                        value={transport.transport_date}
                        onChange={(e) => handleTransportChange(index, 'transport_date', e.target.value)}
                        className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                        placeholder="dd-mm-jjjj"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Tijd
                      </label>
                      <input
                        type="time"
                        value={transport.transport_time}
                        onChange={(e) => handleTransportChange(index, 'transport_time', e.target.value)}
                        className="w-full px-3 py-2 border-b-2 border-yellow-400 focus:outline-none focus:border-yellow-500"
                        placeholder="uu:mm"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Navigation Buttons */}
          <div className="flex justify-between mt-8">
            <div>
              {currentStep > 1 && (
                <button
                  onClick={prevStep}
                  className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Vorige
                </button>
              )}
            </div>
            <div className="flex space-x-4">
              <button
                onClick={() => router.push('/dashboard/organisator/reizen')}
                className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Annuleer
              </button>
              {currentStep < 5 ? (
                <button
                  onClick={nextStep}
                  className="px-6 py-2 bg-yellow-400 text-gray-800 rounded-lg hover:bg-yellow-500 transition-colors font-medium"
                >
                  Verder
                </button>
              ) : (
                <button
                  onClick={handleSubmit}
                  disabled={saving}
                  className="px-6 py-2 bg-yellow-400 text-gray-800 rounded-lg hover:bg-yellow-500 transition-colors font-medium disabled:opacity-50"
                >
                  {saving ? 'Aanmaken...' : 'Aanmaken'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
