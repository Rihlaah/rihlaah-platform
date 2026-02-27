'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService } from '@/lib/database'
import type { Pilgrim } from '@/lib/types'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import DashboardTable, { type Column } from '@/components/ui/DashboardTable'
import PageTitle from '@/components/ui/PageTitle'

const PAGE_SIZE = 50

export default function PelgrimsPage() {
  const [user, setUser] = useState<any>(null)
  const [pilgrims, setPilgrims] = useState<Pilgrim[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('')
  const [sortField, setSortField] = useState<string | null>(null)
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const [page, setPage] = useState(0)
  const [totalCount, setTotalCount] = useState(0)
  const totalCountRef = useRef(0)
  const abortControllerRef = useRef<AbortController | null>(null)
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

  // Synchroniseer totalCountRef met totalCount
  useEffect(() => {
    totalCountRef.current = totalCount
  }, [totalCount])

  // Debounce searchTerm naar debouncedSearchTerm
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchTerm(searchTerm)
    }, 300) // Wacht 300ms na de laatste toetsaanslag

    return () => {
      clearTimeout(handler)
    }
  }, [searchTerm])

  // Reset pagina wanneer debouncedSearchTerm verandert
  useEffect(() => {
    setPage(0)
  }, [debouncedSearchTerm])

  const fetchPilgrims = useCallback(async () => {
    // 1. Annuleer vorig lopend request (belangrijk voor snel typen)
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    // Maak nieuwe controller
    const controller = new AbortController()
    abortControllerRef.current = controller
    const signal = controller.signal

    try {
      setLoading(true)
      
      const term = debouncedSearchTerm ? `%${debouncedSearchTerm}%` : null
      
      // --- FASE 1: DATA OPHALEN (Snel) ---
      // We wachten hierop, want dit moet de gebruiker direct zien
      let dataQuery = supabase
        .from('pilgrims')
        .select('id, voornaam, achternaam, email, mobiel, profielfoto_url, created_at')
        .eq('organisatie_id', user.organisatie_id)
        .range(page * PAGE_SIZE, (page * PAGE_SIZE) + PAGE_SIZE - 1)

      // Gebruik de snelle search_text kolom
      if (term) {
        dataQuery = dataQuery.ilike('search_text', term)
      }
      
      // Sortering
      if (sortField && ['voornaam', 'achternaam', 'email'].includes(sortField)) {
         dataQuery = dataQuery.order(sortField, { ascending: sortDirection === 'asc' })
      } else {
         dataQuery = dataQuery.order('created_at', { ascending: false })
      }

      // Execute Data Query
      const { data: basicPilgrims, error: dataError } = await dataQuery
      
      // Check abort voordat we verder gaan
      if (signal.aborted) return
      
      if (dataError) throw dataError
      
      // --- FASE 1.5: HYDRATION (Reizen ophalen) ---
      let enrichedPilgrims = (basicPilgrims || []) as any[]

      if (enrichedPilgrims.length > 0) {
        const pilgrimIds = enrichedPilgrims.map(p => p.id)
        
        const { data: tripData } = await supabase
          .from('trip_pilgrims')
          .select('pilgrim_id, trips ( reisnaam, status )')
          .in('pilgrim_id', pilgrimIds)
        
        const tripsMap: Record<string, any[]> = {}
        tripData?.forEach((item: any) => {
           if (!tripsMap[item.pilgrim_id]) tripsMap[item.pilgrim_id] = []
           tripsMap[item.pilgrim_id].push(item)
        })

        enrichedPilgrims = enrichedPilgrims.map(p => ({
          ...p,
          trip_pilgrims: tripsMap[p.id] || []
        }))
      }

      // Check abort voordat we UI updaten
      if (signal.aborted) return

      // *** CRUCIAAL: Update UI direct! ***
      // We wachten NIET op de count query. De gebruiker ziet nu resultaat.
      setPilgrims(enrichedPilgrims as Pilgrim[])
      setLoading(false) 

      // --- FASE 2: ACHTERGROND TELLING (Langzamer) ---
      // Alleen nodig als we nog geen totaal hebben of op pagina 0 zitten (nieuwe zoekopdracht)
      const shouldCount = page === 0 || totalCountRef.current === 0
      
      if (shouldCount) {
        let countQuery = supabase
          .from('pilgrims')
          .select('id', { count: 'exact', head: true })
          .eq('organisatie_id', user.organisatie_id)

        if (term) {
          countQuery = countQuery.ilike('search_text', term)
        }
        
        // Fire-and-forget promise (blokkeert de UI niet)
        Promise.resolve(countQuery.then(({ count, error }) => {
          // Check abort voordat we state updaten
          if (signal.aborted) return
          if (!error && count !== null) {
            setTotalCount(count)
            // Update ref voor consistentie
            totalCountRef.current = count
          }
        })).catch((err: Error) => {
            // Negeer abort errors in de count, log echte errors
            if (err.name !== 'AbortError') console.error('Count error:', err)
        })
      }

    } catch (error: any) {
      // Negeer foutmeldingen die komen door onze eigen abort actie
      if (error.name === 'AbortError') {
        return
      }
      console.error('Error fetching pilgrims:', error)
      setError('Er is een fout opgetreden bij het ophalen van de pelgrims.')
      setLoading(false)
    }
  }, [user, page, debouncedSearchTerm, sortField, sortDirection])

  // Fetch pilgrims wanneer dependencies veranderen
  useEffect(() => {
    if (user) {
      fetchPilgrims()
    }
  }, [user, fetchPilgrims])

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection('asc')
    }
  }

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
            <PageTitle title="Pelgrims" subtitle={`${totalCount} pelgrims`} />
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
          data={pilgrims}
          columns={columns}
          onSort={handleSort}
          sortField={sortField}
          sortDirection={sortDirection}
          onRowClick={handlePilgrimClick}
          loading={false}
        />

        {pilgrims.length === 0 && !loading && (
          <div className="text-center py-12">
            {searchTerm.trim() ? (
              <p className="text-gray-500 text-base">Geen pelgrims gevonden voor "{searchTerm}"</p>
            ) : (
              <p className="text-gray-500 text-base">Geen pelgrims gevonden</p>
            )}
          </div>
        )}

        {/* Paginatie Controls */}
        {totalCount > PAGE_SIZE && (
          <div className="flex items-center justify-center gap-4 mt-6">
            <button
              onClick={() => setPage(page - 1)}
              disabled={page === 0}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                page === 0
                  ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                  : 'bg-yellow-400 text-white hover:bg-yellow-500'
              }`}
            >
              Vorige
            </button>
            <span className="text-gray-700 font-medium">
              Pagina {page + 1} van {Math.ceil(totalCount / PAGE_SIZE)}
            </span>
            <button
              onClick={() => setPage(page + 1)}
              disabled={(page + 1) * PAGE_SIZE >= totalCount}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                (page + 1) * PAGE_SIZE >= totalCount
                  ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                  : 'bg-yellow-400 text-white hover:bg-yellow-500'
              }`}
            >
              Volgende
            </button>
          </div>
        )}
      </div>
    </div>
  )
}