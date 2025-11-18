'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, tripService, subscriptionPlanService } from '@/lib/database'
import type { Trip } from '@/lib/types'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import TripSettingsModal from '@/components/ui/TripSettingsModal'
import StandardModal from '@/components/ui/StandardModal'
import { getTripStatusColor, getTripStatusText } from '@/lib/trip-utils'

export default function ReizenPage() {
  const [user, setUser] = useState<any>(null)
  const [trips, setTrips] = useState<Trip[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [showNewTrip, setShowNewTrip] = useState(false)
  const [showSettingsModal, setShowSettingsModal] = useState(false)
  const [showLimitModal, setShowLimitModal] = useState(false)
  const [maxActieveReizen, setMaxActieveReizen] = useState<number | null>(null)
  const [sortField, setSortField] = useState<string | null>(null)
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const router = useRouter()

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
    if (user) {
      loadTrips()
    }
  }, [user])

  const loadTrips = async () => {
    if (!user?.organisatie_id) return

    try {
      setLoading(true)
      setError(null)

      // Load trips from database
      const tripsData = await tripService.getByOrganisatieId(user.organisatie_id)
      setTrips(tripsData)
    } catch (error) {
      console.error('Error loading trips:', error)
      setError('Er is een fout opgetreden bij het laden van de reizen')
    } finally {
      setLoading(false)
    }
  }

  const filteredTrips = trips.filter(trip => {
    if (!searchTerm.trim()) {
      return true // Show all trips if search is empty
    }
    
    const search = searchTerm.toLowerCase().trim()
    const reisnaam = (trip.reisnaam || '').toLowerCase().trim()
    
    // Search only in reisnaam using includes()
    return reisnaam.includes(search)
  })

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection('asc')
    }
  }

  const sortedTrips = [...filteredTrips].sort((a, b) => {
    if (!sortField) return 0

    let aValue: any
    let bValue: any

    switch (sortField) {
      case 'startdatum':
        aValue = new Date(a.startdatum)
        bValue = new Date(b.startdatum)
        break
      case 'einddatum':
        aValue = new Date(a.einddatum)
        bValue = new Date(b.einddatum)
        break
      case 'status':
        // Use status from database
        const statusOrder = { 'gepland': 0, 'op_reis': 1, 'gearchiveerd': 2 }
        aValue = statusOrder[a.status as keyof typeof statusOrder] ?? 3
        bValue = statusOrder[b.status as keyof typeof statusOrder] ?? 3
        break
      default:
        return 0
    }

    if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1
    if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1
    return 0
  })


  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    })
  }

  const handleTripClick = (tripId: string) => {
    // Navigate to trip details page
    router.push(`/dashboard/organisator/reizen/${tripId}`)
  }

  const handleNewTripClick = async () => {
    if (!user?.organisatie_id) return

    try {
      // Get access token for API call
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        // On error, allow navigation (don't block user if check fails)
        router.push('/dashboard/organisator/reizen/nieuw')
        return
      }

      // Check trip limit before navigating via API route
      const activeTripsCount = await tripService.getActiveTripsCount(user.organisatie_id)
      
      // Get limits via API route (server-side)
      const limitsResponse = await fetch(`/api/subscription-plans/limits?organisatie_id=${user.organisatie_id}`, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`
        }
      })

      if (!limitsResponse.ok) {
        // On error, allow navigation (don't block user if check fails)
        router.push('/dashboard/organisator/reizen/nieuw')
        return
      }

      const { limits } = await limitsResponse.json()
      
      if (limits) {
        // If maxActieveReizen is -1, it means unlimited
        if (limits.maxActieveReizen !== -1 && activeTripsCount >= limits.maxActieveReizen) {
          setMaxActieveReizen(limits.maxActieveReizen)
          setShowLimitModal(true)
          return
        }
      } else {
        // No active subscription found - show error
        setMaxActieveReizen(0)
        setShowLimitModal(true)
        return
      }
      
      // Limit not reached, navigate to new trip page
      router.push('/dashboard/organisator/reizen/nieuw')
    } catch (error) {
      console.error('Error checking trip limit:', error)
      // On error, allow navigation (don't block user if check fails)
      router.push('/dashboard/organisator/reizen/nieuw')
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="reizen" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
            <div className="h-10 bg-gray-200 rounded w-1/3 mb-6"></div>
            <div className="bg-white rounded-lg shadow">
              <div className="h-12 bg-gray-200 rounded-t-lg"></div>
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-16 bg-gray-100 border-b border-gray-200"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="reizen" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-800">{error}</p>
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
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-yellow-400">Reizen</h1>
          
          <div className="flex items-center space-x-4">
            {/* Search */}
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <input
                type="text"
                placeholder="Zoeken"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-64 pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
              />
            </div>

            {/* New Trip Button */}
            <button
              onClick={handleNewTripClick}
              className="bg-yellow-400 text-white px-6 py-2 rounded-lg hover:bg-yellow-500 transition-colors font-medium"
            >
              Nieuwe reis aanmaken
            </button>

            {/* Settings Icon */}
            <button 
              onClick={() => setShowSettingsModal(true)}
              className="p-2 text-yellow-400 hover:text-yellow-500 transition-colors"
            >
              <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </button>
          </div>
        </div>

        {/* Trips Table */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                    Reisnaam
                  </th>
                  <th 
                    className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-700 select-none"
                    onClick={() => handleSort('startdatum')}
                  >
                    <div className="flex items-center justify-center space-x-1">
                      <span>Startdatum</span>
                      {sortField === 'startdatum' && (
                        <span className="text-yellow-500">
                          {sortDirection === 'asc' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                  </th>
                  <th 
                    className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-700 select-none"
                    onClick={() => handleSort('einddatum')}
                  >
                    <div className="flex items-center justify-center space-x-1">
                      <span>Einddatum</span>
                      {sortField === 'einddatum' && (
                        <span className="text-yellow-500">
                          {sortDirection === 'asc' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                    Groepen
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                    Pelgrims
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                    Begeleiders
                  </th>
                  <th 
                    className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-700 select-none"
                    onClick={() => handleSort('status')}
                  >
                    <div className="flex items-center justify-center space-x-1">
                      <span>Status</span>
                      {sortField === 'status' && (
                        <span className="text-yellow-500">
                          {sortDirection === 'asc' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {sortedTrips.map((trip) => (
                  <tr key={trip.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => handleTripClick(trip.id)}>
                    <td className="px-6 py-4 whitespace-nowrap text-base font-medium text-gray-900 text-center">
                      {trip.reisnaam}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                      {formatDate(trip.startdatum)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                      {formatDate(trip.einddatum)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                      {trip.groups_count}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                      {trip.pelgrims_count}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                      {trip.begeleiders_info || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <span className={`inline-flex px-2 py-1 text-sm font-semibold rounded-full ${getTripStatusColor(trip.status as 'gepland' | 'op_reis' | 'gearchiveerd')}`}>
                        {getTripStatusText(trip.status as 'gepland' | 'op_reis' | 'gearchiveerd')}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-base font-medium text-center">
                      <button className="text-yellow-400 hover:text-yellow-500">
                        <img 
                          src="/Arrow_icon.png" 
                          alt="Navigate" 
                          className="w-[40px] h-[40px]"
                        />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {sortedTrips.length === 0 && (
          <div className="text-center py-12">
            {searchTerm.trim() ? (
              <p className="text-gray-500 text-base">Geen reizen gevonden met "{searchTerm}" in de reisnaam</p>
            ) : trips.length === 0 ? (
              <p className="text-gray-500 text-base">Geen reizen gevonden</p>
            ) : null}
          </div>
        )}
      </div>

      {/* Trip Settings Modal */}
      {user && (
        <TripSettingsModal
          isOpen={showSettingsModal}
          onClose={() => setShowSettingsModal(false)}
          organisatieId={user.organisatie_id}
          onSettingsUpdated={() => {
            // Optionally reload trips or show success message
            console.log('Trip settings updated')
          }}
        />
      )}

      {/* Trip Limit Modal */}
      <StandardModal
        isOpen={showLimitModal}
        onClose={() => setShowLimitModal(false)}
        title="Maximum aantal reizen bereikt"
      >
        <p className="text-center text-gray-600">
          {maxActieveReizen !== null && maxActieveReizen > 0 
            ? `Het maximum van ${maxActieveReizen} actieve reizen is bereikt. Nieuwe reizen kunnen niet worden aangemaakt. Neem contact op met uw accountmanager om uw licentie aan te passen.`
            : 'Geen actief abonnementsplan gevonden. Neem contact op met uw accountmanager.'}
        </p>
      </StandardModal>
    </div>
  )
}
