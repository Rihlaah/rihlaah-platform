'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService } from '@/lib/database'
import type { Pilgrim } from '@/lib/types'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import DashboardTable, { type Column } from '@/components/ui/DashboardTable'

export default function PelgrimsPage() {
  const [user, setUser] = useState<any>(null)
  const [pilgrims, setPilgrims] = useState<Pilgrim[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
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
      fetchPilgrims()
    }
  }, [user])

  const fetchPilgrims = async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('pilgrims')
        .select(`
          id,
          voornaam,
          achternaam,
          email,
          mobiel,
          profielfoto_url,
          trip_pilgrims (
            trips (
              reisnaam,
              status
            )
          )
        `)
        .eq('organisatie_id', user.organisatie_id)

      if (error) throw error
      setPilgrims((data || []) as unknown as Pilgrim[])
    } catch (error) {
      console.error('Error fetching pilgrims:', error)
      setError('Er is een fout opgetreden bij het ophalen van de pelgrims.')
    } finally {
      setLoading(false)
    }
  }

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection('asc')
    }
  }

  const filteredPilgrims = pilgrims.filter(pilgrim => {
    if (!searchTerm.trim()) {
      return true // Show all pilgrims if search is empty
    }
    
    const search = searchTerm.toLowerCase().trim()
    const voornaam = (pilgrim.voornaam || '').toLowerCase().trim()
    const achternaam = (pilgrim.achternaam || '').toLowerCase().trim()
    const email = (pilgrim.email || '').toLowerCase().trim()
    const mobiel = (pilgrim.mobiel || '').toLowerCase().trim()
    
    // Search only in voornaam, achternaam, email, and mobiel - must start with search term
    return voornaam.startsWith(search) || 
           achternaam.startsWith(search) || 
           email.startsWith(search) ||
           mobiel.startsWith(search)
  })

  const sortedPilgrims = [...filteredPilgrims].sort((a, b) => {
    let aValue: any, bValue: any

    switch (sortField) {
      case 'voornaam':
        // Handle null/undefined values - sort them to the end
        if (!a.voornaam && !b.voornaam) return 0
        if (!a.voornaam) return 1
        if (!b.voornaam) return -1
        aValue = a.voornaam.toLowerCase()
        bValue = b.voornaam.toLowerCase()
        break
      case 'achternaam':
        // Handle null/undefined values - sort them to the end
        if (!a.achternaam && !b.achternaam) return 0
        if (!a.achternaam) return 1
        if (!b.achternaam) return -1
        aValue = a.achternaam.toLowerCase()
        bValue = b.achternaam.toLowerCase()
        break
      case 'email':
        // Handle null/undefined values - sort them to the end
        if (!a.email && !b.email) return 0
        if (!a.email) return 1
        if (!b.email) return -1
        aValue = a.email.toLowerCase()
        bValue = b.email.toLowerCase()
        break
      case 'reizen':
        // Sort by number of trips, then by trip name
        const aTrips = (a as any).trip_pilgrims || []
        const bTrips = (b as any).trip_pilgrims || []
        if (aTrips.length !== bTrips.length) {
          aValue = aTrips.length
          bValue = bTrips.length
        } else {
          // If same number of trips, sort by first trip name
          const aFirstTrip = aTrips[0]?.trips?.reisnaam || ''
          const bFirstTrip = bTrips[0]?.trips?.reisnaam || ''
          aValue = aFirstTrip.toLowerCase()
          bValue = bFirstTrip.toLowerCase()
        }
        break
      default:
        return 0
    }

    if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1
    if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1
    return 0
  })

  // Define columns for DashboardTable
  const columns: Column<Pilgrim & { trip_pilgrims?: any[] }>[] = [
    {
      header: '',
      render: (pilgrim) => (
        <div className="w-8 h-8 rounded-full flex items-center justify-center overflow-hidden mx-auto">
          {pilgrim.profielfoto_url ? (
            <img
              src={pilgrim.profielfoto_url}
              alt={`${pilgrim.voornaam} ${pilgrim.achternaam}`}
              className="w-full h-full object-cover"
              onError={(e) => {
                // Hide the image and show fallback
                e.currentTarget.style.display = 'none'
                const fallback = e.currentTarget.nextElementSibling as HTMLElement
                if (fallback) fallback.style.display = 'flex'
              }}
            />
          ) : null}
          <div
            className={`w-full h-full bg-gray-300 flex items-center justify-center ${pilgrim.profielfoto_url ? 'hidden' : ''}`}
            style={{ display: pilgrim.profielfoto_url ? 'none' : 'flex' }}
          >
            <span className="text-xs font-medium text-gray-600">
              {pilgrim.voornaam.charAt(0).toUpperCase()}
            </span>
          </div>
        </div>
      ),
    },
    {
      header: 'Voornaam',
      render: (pilgrim) => <span className="font-medium">{pilgrim.voornaam}</span>,
      sortable: true,
      field: 'voornaam',
    },
    {
      header: 'Achternaam',
      render: (pilgrim) => pilgrim.achternaam,
      sortable: true,
      field: 'achternaam',
    },
    {
      header: 'E-mail adres',
      render: (pilgrim) => pilgrim.email,
      sortable: true,
      field: 'email',
    },
    {
      header: 'Mobiel',
      render: (pilgrim) => pilgrim.mobiel || '-',
    },
    {
      header: 'Reizen',
      render: (pilgrim) => {
        const tripPilgrims = (pilgrim as any).trip_pilgrims || []
        // Filter out archived trips
        const activeTrips = tripPilgrims.filter((tp: any) =>
          tp.trips && tp.trips.status !== 'gearchiveerd'
        )

        if (activeTrips.length > 0) {
          return activeTrips.map((tp: any, idx: number) => (
            <div key={idx}>{tp.trips?.reisnaam || '-'}</div>
          ))
        } else {
          return '-'
        }
      },
      sortable: true,
      field: 'reizen',
    },
  ]

  const handlePilgrimClick = (pilgrim: Pilgrim & { trip_pilgrims?: any[] }) => {
    router.push(`/dashboard/organisator/pelgrims/${pilgrim.id}`)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="pelgrims" />
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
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
        <OrganisatorHeader currentPage="pelgrims" />
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-800">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="pelgrims" />
      
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-yellow-400">Pelgrims</h1>
            <p className="text-gray-600 mt-1">{pilgrims.length} pelgrims</p>
          </div>
          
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

            {/* New Pilgrim Button */}
            <button
              onClick={() => router.push('/dashboard/organisator/pelgrims/nieuw')}
              className="bg-yellow-400 text-white px-6 py-2 rounded-lg hover:bg-yellow-500 transition-colors font-medium"
            >
              Nieuwe pelgrim toevoegen
            </button>
          </div>
        </div>

        {/* Pilgrims Table */}
        <DashboardTable
          data={sortedPilgrims}
          columns={columns}
          onSort={handleSort}
          sortField={sortField}
          sortDirection={sortDirection}
          onRowClick={handlePilgrimClick}
          loading={false}
        />

        {sortedPilgrims.length === 0 && !loading && (
          <div className="text-center py-12">
            {searchTerm.trim() ? (
              <p className="text-gray-500 text-base">Geen pelgrims gevonden die beginnen met "{searchTerm}"</p>
            ) : pilgrims.length === 0 ? (
              <p className="text-gray-500 text-base">Geen pelgrims gevonden</p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}