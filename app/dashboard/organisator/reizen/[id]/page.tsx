'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, tripService } from '@/lib/database'
import type { TripWithDetails } from '@/lib/types'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'

export default function TripDetailPage() {
  const params = useParams()
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [trip, setTrip] = useState<TripWithDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'reisinformatie' | 'statistieken'>('reisinformatie')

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
      } catch (error) {
        console.error('Error getting user:', error)
        router.push('/login')
      }
    }

    getUser()
  }, [router])

  useEffect(() => {
    if (user && params.id) {
      loadTrip()
    }
  }, [user, params.id])

  const loadTrip = async () => {
    if (!params.id) return

    try {
      setLoading(true)
      setError(null)

      const tripData = await tripService.getWithDetails(params.id as string)
      setTrip(tripData)
    } catch (error) {
      console.error('Error loading trip:', error)
      setError('Er is een fout opgetreden bij het laden van de reis')
    } finally {
      setLoading(false)
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    })
  }

  const formatTime = (timeString: string) => {
    return timeString.substring(0, 5) // Remove seconds if present
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="reizen" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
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

  if (error || !trip) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="reizen" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-800">{error || 'Reis niet gevonden'}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="reizen" />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8">
          {/* Tab Navigation */}
          <div className="mt-6 border-b border-gray-200">
            <nav className="flex w-full">
              <button
                onClick={() => setActiveTab('reisinformatie')}
                className={`flex-1 py-2 px-4 text-lg font-medium ${
                  activeTab === 'reisinformatie'
                    ? 'border-b-2 border-yellow-400 text-gray-900'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Reisinformatie
              </button>
              <button
                onClick={() => setActiveTab('statistieken')}
                className={`flex-1 py-2 px-4 text-lg font-medium ${
                  activeTab === 'statistieken'
                    ? 'border-b-2 border-yellow-400 text-gray-900'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Statistieken & Configuratie
              </button>
            </nav>
          </div>
        </div>

        {activeTab === 'reisinformatie' && (
          <div className="space-y-8">
            {/* Reisgegevens Section */}
            <div className="bg-white rounded-lg shadow p-6">
              {/* Trip Title with Edit Icon */}
              <div className="flex items-center mb-6">
                <h3 className="text-2xl font-bold text-gray-800">{trip.reisnaam} - {trip.aantal_dagen} dagen</h3>
                <button className="ml-2">
                  <img src="/edit-icon.png" alt="Edit" className="h-5 w-5" />
                </button>
              </div>
              
              {/* Trip Details Grid */}
              <div className="grid grid-cols-3 gap-6">
                <div>
                  <p className="text-sm font-bold text-gray-900">Startdatum</p>
                  <p className="text-sm text-gray-900">{formatDate(trip.startdatum)}</p>
                </div>
                <div>
                  <p className="text-sm font-bold text-gray-900">Einddatum</p>
                  <p className="text-sm text-gray-900">{formatDate(trip.einddatum)}</p>
                </div>
                <div>
                  <p className="text-sm font-bold text-gray-900">Aantal steden</p>
                  <p className="text-sm text-gray-900">{trip.aantal_steden || '2'}</p>
                </div>
              </div>
            </div>

            {/* Vlucht Section */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center mb-6">
                <h2 className="text-xl font-semibold text-gray-800 border-b-2 border-yellow-400 pb-2">
                  Vlucht
                </h2>
                <button className="ml-2">
                  <img src="/edit-icon.png" alt="Edit" className="h-5 w-5" />
                </button>
              </div>

              {trip.flights.length > 0 ? (
                <div className="space-y-6">
                  {trip.flights.map((flight, index) => (
                    <div key={flight.id} className="border border-gray-200 rounded-lg p-4">
                      <h3 className="text-lg font-medium text-gray-800 mb-4">
                        {flight.flight_type === 'heen' ? 'Heenvlucht' : 'Terugvlucht'}
                      </h3>
                      <div className="grid grid-cols-3 gap-6">
                        <div>
                          <p className="text-sm font-bold text-gray-900">Vluchttype</p>
                          <p className="text-sm text-gray-900">{flight.flight_type === 'heen' ? 'Direct' : 'Direct'}</p>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-gray-900">Airline</p>
                          <p className="text-sm text-gray-900">{flight.airline}</p>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-gray-900">Vluchtnummer</p>
                          <p className="text-sm text-gray-900">{flight.flight_number}</p>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-gray-900">Vertrektijd</p>
                          <p className="text-sm text-gray-900">{formatTime(flight.departure_time)}</p>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-gray-900">Vertrek luchthaven</p>
                          <p className="text-sm text-gray-900">{flight.departure_airport}</p>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-gray-900">Aankomst luchthaven</p>
                          <p className="text-sm text-gray-900">{flight.arrival_airport}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500">Geen vluchtinformatie beschikbaar</p>
              )}
            </div>

            {/* Verblijf Section */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center mb-6">
                <h2 className="text-xl font-semibold text-gray-800 border-b-2 border-yellow-400 pb-2">
                  Verblijf
                </h2>
                <button className="ml-2">
                  <img src="/edit-icon.png" alt="Edit" className="h-5 w-5" />
                </button>
              </div>

              {trip.accommodations.length > 0 ? (
                <div className="space-y-6">
                  {trip.accommodations.map((accommodation, index) => (
                    <div key={accommodation.id} className="border border-gray-200 rounded-lg p-4">
                      <h3 className="text-lg font-medium text-gray-800 mb-4">Stad {index + 1}</h3>
                      <div className="grid grid-cols-3 gap-6">
                        <div>
                          <p className="text-sm font-bold text-gray-900">Stad</p>
                          <p className="text-sm text-gray-900">{accommodation.city}</p>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-gray-900">Hotel</p>
                          <p className="text-sm text-gray-900">{accommodation.hotel_name}</p>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-gray-900">Check-in</p>
                          <p className="text-sm text-gray-900">{formatDate(accommodation.check_in_date)}</p>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-gray-900">Check-out</p>
                          <p className="text-sm text-gray-900">{formatDate(accommodation.check_out_date)}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500">Geen verblijfinformatie beschikbaar</p>
              )}
            </div>

            {/* Transport Section */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center mb-6">
                <h2 className="text-xl font-semibold text-gray-800 border-b-2 border-yellow-400 pb-2">
                  Transport
                </h2>
                <button className="ml-2">
                  <img src="/edit-icon.png" alt="Edit" className="h-5 w-5" />
                </button>
              </div>

              {trip.transport.length > 0 ? (
                <div className="space-y-4">
                  {trip.transport.map((transport) => (
                    <div key={transport.id} className="border border-gray-200 rounded-lg p-4">
                      <div className="grid grid-cols-3 gap-6">
                        <div>
                          <p className="text-sm font-bold text-gray-900">Route</p>
                          <p className="text-sm text-gray-900">{transport.route_name}</p>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-gray-900">Transporttype</p>
                          <p className="text-sm text-gray-900">{transport.transport_type}</p>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-gray-900">Datum & Tijd</p>
                          <p className="text-sm text-gray-900">
                            {formatDate(transport.transport_date)} - {formatTime(transport.transport_time)}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500">Geen transportinformatie beschikbaar</p>
              )}
            </div>

            {/* Pelgrims Section */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center">
                  <h2 className="text-xl font-semibold text-gray-800">Pelgrims</h2>
                  <button className="ml-2">
                    <img src="/edit-icon.png" alt="Edit" className="h-5 w-5" />
                  </button>
                </div>
                <div className="flex items-center space-x-4">
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Zoeken"
                      className="pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                    />
                    <svg className="absolute left-3 top-2.5 h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                  <button className="bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors">
                    Importeren
                  </button>
                </div>
              </div>
              <p className="text-gray-500">
                Er zijn nog geen pelgrims gekoppeld aan deze reis. Importeer pelgrims, zodat deze automatisch aan een groep worden toegevoegd.
              </p>
            </div>

            {/* Groepen Section */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center">
                  <h2 className="text-xl font-semibold text-gray-800">Groepen</h2>
                  <button className="ml-2">
                    <img src="/edit-icon.png" alt="Edit" className="h-5 w-5" />
                  </button>
                </div>
                <div className="flex items-center space-x-4">
                  <button className="bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors">
                    Toevoegen
                  </button>
                  <button className="p-2 text-gray-400 hover:text-gray-600">
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                  </button>
                </div>
              </div>
              <p className="text-gray-500">
                Er zijn nog geen groepen aangemaakt. Druk op de knop 'Aanmaken' om de pelgrims automatisch in groepen in te delen.
              </p>
            </div>

            {/* Kamerindeling Section */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center">
                  <h2 className="text-xl font-semibold text-gray-800">Kamerindeling</h2>
                  <button className="ml-2">
                    <img src="/edit-icon.png" alt="Edit" className="h-5 w-5" />
                  </button>
                </div>
                <button className="bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors">
                  Kamers indelen
                </button>
              </div>
              
              <div className="grid grid-cols-2 gap-6">
                {trip.accommodations.map((accommodation, index) => (
                  <div key={accommodation.id} className="border border-gray-200 rounded-lg p-4">
                    <h3 className="text-lg font-medium text-gray-800 mb-4">{accommodation.city}</h3>
                    <div className="grid grid-cols-1 gap-4">
                      <div>
                        <p className="text-sm font-bold text-gray-900">Hotel</p>
                        <p className="text-sm text-gray-900">{accommodation.hotel_name}</p>
                      </div>
                      <div>
                        <p className="text-sm font-bold text-gray-900">Status</p>
                        <p className="text-sm text-gray-900">Kamer beschikbaarheid niet ingevoerd</p>
                      </div>
                      <div>
                        <p className="text-sm font-bold text-gray-900">Status</p>
                        <p className="text-sm text-gray-900">Kamerverdeling niet uitgevoerd</p>
                      </div>
                      <button className="mt-4 text-yellow-400 hover:text-yellow-500 text-sm font-medium">
                        Bekijken
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Reisschema Section */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center">
                  <h2 className="text-xl font-semibold text-gray-800">Reisschema</h2>
                  <button className="ml-2">
                    <img src="/edit-icon.png" alt="Edit" className="h-5 w-5" />
                  </button>
                </div>
                <button className="bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors">
                  Schema aanmaken
                </button>
              </div>
              <p className="text-gray-500">Geen reisschema beschikbaar</p>
            </div>
          </div>
        )}

        {activeTab === 'statistieken' && (
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-6">Statistieken & Configuratie</h2>
            <p className="text-gray-500">Statistieken en configuratie opties komen hier</p>
          </div>
        )}
      </div>
    </div>
  )
}
