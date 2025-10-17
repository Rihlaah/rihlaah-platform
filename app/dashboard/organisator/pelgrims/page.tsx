'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, pilgrimService } from '@/lib/database'
import type { Pilgrim } from '@/lib/types'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'

export default function PelgrimsPage() {
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [pilgrims, setPilgrims] = useState<Pilgrim[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [sortField, setSortField] = useState<'voornaam' | 'achternaam' | 'email' | 'accountstatus'>('achternaam')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')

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
      } finally {
        setLoading(false)
      }
    }

    getUser()
  }, [router])

  useEffect(() => {
    if (user) {
      loadPilgrims()
    }
  }, [user])

  const loadPilgrims = async () => {
    if (!user?.organisatie_id) return

    try {
      const pilgrimsData = await pilgrimService.getByOrganisatieId(user.organisatie_id)
      setPilgrims(pilgrimsData)
    } catch (error) {
      console.error('Error loading pilgrims:', error)
      setError('Er is een fout opgetreden bij het laden van de pelgrims')
    }
  }

  const handleSort = (field: 'voornaam' | 'achternaam' | 'email' | 'accountstatus') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection('asc')
    }
  }

  const formatDate = (dateString: string) => {
    if (!dateString) return '-'
    const date = new Date(dateString)
    return date.toLocaleDateString('nl-NL')
  }

  const getStatusColor = (status: string) => {
    return status === 'Actief' ? 'text-green-600 bg-green-100' : 'text-red-600 bg-red-100'
  }

  const filteredPilgrims = pilgrims.filter(pilgrim => {
    const searchLower = searchTerm.toLowerCase()
    return (
      pilgrim.voornaam.toLowerCase().includes(searchLower) ||
      pilgrim.achternaam.toLowerCase().includes(searchLower) ||
      pilgrim.email.toLowerCase().includes(searchLower) ||
      pilgrim.mobiel?.toLowerCase().includes(searchLower)
    )
  })

  const sortedPilgrims = [...filteredPilgrims].sort((a, b) => {
    const aValue = a[sortField]
    const bValue = b[sortField]
    
    if (sortDirection === 'asc') {
      return aValue < bValue ? -1 : aValue > bValue ? 1 : 0
    } else {
      return aValue > bValue ? -1 : aValue < bValue ? 1 : 0
    }
  })

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="pelgrims" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex justify-center items-center h-64">
            <div className="text-lg-custom text-gray-600">Laden...</div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="pelgrims" />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-yellow-400">Pelgrims</h1>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        {/* Actions */}
        <div className="mb-6 flex justify-between items-center">
          <div className="flex items-center space-x-4">
            {/* Search Bar */}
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
                className="block w-64 pl-10 pr-3 py-2 border border-gray-300 rounded-lg leading-5 bg-white placeholder-gray-500 focus:outline-none focus:placeholder-gray-400 focus:ring-1 focus:ring-yellow-400 focus:border-yellow-400 sm:text-lg-custom"
              />
            </div>
            <div className="text-lg-custom text-gray-600">
              {filteredPilgrims.length} pelgrim{filteredPilgrims.length !== 1 ? 's' : ''} gevonden
            </div>
          </div>
          <button
            onClick={() => router.push('/dashboard/organisator/pelgrims/nieuw')}
            className="bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors font-medium"
          >
            Nieuwe pelgrim
          </button>
        </div>

        {/* Pilgrims Table */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-base font-medium text-gray-500 uppercase tracking-wider">
                  </th>
                  <th 
                    className="px-6 py-3 text-base font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                    onClick={() => handleSort('voornaam')}
                  >
                    <div className="flex items-center justify-center">
                      <span>Voornaam</span>
                      {sortField === 'voornaam' && (
                        <span className="ml-1">
                          {sortDirection === 'asc' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                  </th>
                  <th 
                    className="px-6 py-3 text-base font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                    onClick={() => handleSort('achternaam')}
                  >
                    <div className="flex items-center justify-center">
                      <span>Achternaam</span>
                      {sortField === 'achternaam' && (
                        <span className="ml-1">
                          {sortDirection === 'asc' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                  </th>
                  <th 
                    className="px-6 py-3 text-base font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                    onClick={() => handleSort('email')}
                  >
                    <div className="flex items-center justify-center">
                      <span>E-mail adres</span>
                      {sortField === 'email' && (
                        <span className="ml-1">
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
                  <th className="px-6 py-3 text-base font-medium text-gray-500 uppercase tracking-wider">
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {sortedPilgrims.map((pilgrim) => (
                  <tr key={pilgrim.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex justify-center">
                        {pilgrim.profielfoto_url ? (
                          <img
                            src={pilgrim.profielfoto_url}
                            alt={`${pilgrim.voornaam} ${pilgrim.achternaam}`}
                            className="h-10 w-10 rounded-full object-cover"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-full bg-yellow-400 flex items-center justify-center">
                            <span className="text-lg-custom font-medium text-gray-800">
                              {pilgrim.voornaam.charAt(0)}
                            </span>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center justify-center text-lg-custom text-gray-900">{pilgrim.voornaam}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center justify-center text-lg-custom text-gray-900">{pilgrim.achternaam}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center justify-center text-lg-custom text-gray-900">{pilgrim.email}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <div className="text-lg-custom text-gray-900">{pilgrim.mobiel}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <div className="text-lg-custom text-gray-900">
                        {(pilgrim as any).trip_pilgrims && (pilgrim as any).trip_pilgrims.length > 0
                          ? (pilgrim as any).trip_pilgrims.map((tp: any, idx: number) => (
                              <div key={idx}>{tp.trips?.reisnaam || '-'}</div>
                            ))
                          : '-'}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-center">
                      <button
                        onClick={() => router.push(`/dashboard/organisator/pelgrims/${pilgrim.id}`)}
                        className="text-yellow-400 hover:text-yellow-500 transition-colors"
                      >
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

          {filteredPilgrims.length === 0 && (
            <div className="text-center py-12">
              <div className="text-gray-500 text-lg-custom">
                {searchTerm ? 'Geen pelgrims gevonden voor deze zoekterm' : 'Geen pelgrims gevonden'}
              </div>
              <div className="text-gray-400 text-lg-custom mt-2">
                {searchTerm ? 'Probeer een andere zoekterm' : 'Voeg je eerste pelgrim toe om te beginnen'}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
