'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService } from '@/lib/database'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'

interface Guide {
  id: string
  voornaam: string
  achternaam: string
  email: string
  mobiel: string
  profielfoto_url: string | null
  groep_id: string | null
  activeGroupInfo?: {
    reisnaam: string
    group_name: string
  } | null
}

export default function BegeleidersPage() {
  const [user, setUser] = useState<any>(null)
  const [guides, setGuides] = useState<Guide[]>([])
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
      fetchGuides()
    }
  }, [user])

  const fetchGuides = async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('guides')
        .select(`
          id,
          voornaam,
          achternaam,
          email,
          mobiel,
          profielfoto_url,
          groep_id
        `)
        .eq('organisatie_id', user.organisatie_id)

      if (error) throw error
      
      // For each guide, fetch active group info (reis + group)
      const guidesWithGroupInfo = await Promise.all((data || []).map(async (guide) => {
        // Find groups where this guide is assigned
        const { data: groups, error: groupError } = await supabase
          .from('groups')
          .select(`
            group_name,
            trip_id,
            trip:trips(
              reisnaam,
              status
            )
          `)
          .eq('guide_id', guide.id)

        if (groupError) {
          console.error('Error fetching groups for guide:', guide.id, groupError)
          return { ...guide, activeGroupInfo: null }
        }

        // Filter for active trips (op_reis or gepland) and take the first one
        if (groups && groups.length > 0) {
          const activeGroup = groups.find((group: any) => {
            const trip = group.trip as any
            return trip && (trip.status === 'op_reis' || trip.status === 'gepland')
          })

          if (activeGroup) {
            const trip = activeGroup.trip as any
            return {
              ...guide,
              activeGroupInfo: {
                reisnaam: trip.reisnaam,
                group_name: activeGroup.group_name
              }
            }
          }
        }

        return { ...guide, activeGroupInfo: null }
      }))

      setGuides(guidesWithGroupInfo)
    } catch (error) {
      console.error('Error fetching guides:', error)
      setError('Er is een fout opgetreden bij het ophalen van de begeleiders.')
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

  const filteredGuides = guides.filter(guide => {
    if (!searchTerm.trim()) {
      return true // Show all guides if search is empty
    }
    
    const search = searchTerm.toLowerCase().trim()
    const voornaam = (guide.voornaam || '').toLowerCase().trim()
    const achternaam = (guide.achternaam || '').toLowerCase().trim()
    const email = (guide.email || '').toLowerCase().trim()
    const mobiel = (guide.mobiel || '').toLowerCase().trim()
    
    // Search only in voornaam, achternaam, email, and mobiel - must start with search term
    return voornaam.startsWith(search) || 
           achternaam.startsWith(search) || 
           email.startsWith(search) ||
           mobiel.startsWith(search)
  })

  const sortedGuides = [...filteredGuides].sort((a, b) => {
    let aValue: any, bValue: any

    switch (sortField) {
      case 'voornaam':
        aValue = a.voornaam.toLowerCase()
        bValue = b.voornaam.toLowerCase()
        break
      case 'achternaam':
        aValue = a.achternaam.toLowerCase()
        bValue = b.achternaam.toLowerCase()
        break
      case 'email':
        aValue = a.email.toLowerCase()
        bValue = b.email.toLowerCase()
        break
      default:
        return 0
    }

    if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1
    if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1
    return 0
  })

  const handleEditGuide = (guideId: string) => {
    router.push(`/dashboard/organisator/begeleiders/${guideId}`)
  }


  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="begeleiders" />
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
        <OrganisatorHeader currentPage="begeleiders" />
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
      <OrganisatorHeader currentPage="begeleiders" />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-yellow-400">Begeleiders</h1>
            <p className="text-gray-600 mt-1">{guides.length} begeleiders</p>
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

            {/* New Guide Button */}
            <button
              onClick={() => router.push('/dashboard/organisator/begeleiders/nieuw')}
              className="bg-yellow-400 text-white px-6 py-2 rounded-lg hover:bg-yellow-500 transition-colors font-medium"
            >
              Nieuwe begeleider toevoegen
            </button>
                </div>
              </div>
              
        {/* Guides Table */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                  </th>
                  <th 
                    className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-700 select-none"
                    onClick={() => handleSort('voornaam')}
                  >
                    <div className="flex items-center justify-center space-x-1">
                      <span>Voornaam</span>
                      {sortField === 'voornaam' && (
                        <span className="text-yellow-500">
                          {sortDirection === 'asc' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                  </th>
                  <th 
                    className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-700 select-none"
                    onClick={() => handleSort('achternaam')}
                  >
                    <div className="flex items-center justify-center space-x-1">
                      <span>Achternaam</span>
                      {sortField === 'achternaam' && (
                        <span className="text-yellow-500">
                          {sortDirection === 'asc' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                  </th>
                  <th 
                    className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-700 select-none"
                    onClick={() => handleSort('email')}
                  >
                    <div className="flex items-center justify-center space-x-1">
                      <span>E-mail adres</span>
                      {sortField === 'email' && (
                        <span className="text-yellow-500">
                          {sortDirection === 'asc' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                    Mobiel
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                    Groep
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {sortedGuides.map((guide) => (
                  <tr key={guide.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => handleEditGuide(guide.id)}>
                    <td className="px-6 py-4 whitespace-nowrap text-base font-medium text-gray-900 text-center">
                      <div className="w-8 h-8 rounded-full flex items-center justify-center overflow-hidden mx-auto">
                        {guide.profielfoto_url ? (
                          <img
                            src={guide.profielfoto_url}
                            alt={`${guide.voornaam} ${guide.achternaam}`}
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
                          className={`w-full h-full bg-gray-300 flex items-center justify-center ${guide.profielfoto_url ? 'hidden' : ''}`}
                          style={{ display: guide.profielfoto_url ? 'none' : 'flex' }}
                        >
                          <span className="text-xs font-medium text-gray-600">
                            {guide.voornaam.charAt(0).toUpperCase()}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-base font-medium text-gray-900 text-center">
                      {guide.voornaam}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                      {guide.achternaam}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                      {guide.email}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                      {guide.mobiel || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-base text-center">
                      {guide.activeGroupInfo 
                        ? <span className="text-gray-900">{`${guide.activeGroupInfo.reisnaam} - ${guide.activeGroupInfo.group_name}`}</span>
                        : <span style={{ color: '#94a3b8' }}>Niet gekoppeld aan een actieve reisgroep</span>}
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

        {sortedGuides.length === 0 && (
          <div className="text-center py-12">
            {searchTerm.trim() ? (
              <p className="text-gray-500 text-base">Geen begeleiders gevonden die beginnen met "{searchTerm}"</p>
            ) : guides.length === 0 ? (
              <p className="text-gray-500 text-base">Geen begeleiders gevonden</p>
            ) : null}
          </div>
        )}

      </div>
    </div>
  )
}