'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, groupService } from '@/lib/database'
import type { Group, Pilgrim } from '@/lib/types'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'

export default function GroupDetailPage() {
  const params = useParams()
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [group, setGroup] = useState<Group | null>(null)
  const [pilgrims, setPilgrims] = useState<Pilgrim[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')

  // Get IDs from params
  const tripId = params.id as string
  const groupId = params.groupId as string

  useEffect(() => {
    const getUser = async () => {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        if (!authUser) {
          router.push('/login')
          return
        }

        const userData = await userService.getByAuthUserId(authUser.id)
        if (!userData || userData.role !== 'organisator') {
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
    if (user && groupId) {
      loadGroup()
    }
  }, [user, groupId])

  const loadGroup = async () => {
    try {
      setLoading(true)
      setError(null)

      const groupData = await groupService.getById(groupId)
      setGroup(groupData)
      setPilgrims(groupData.pilgrims || [])
    } catch (error) {
      console.error('Error loading group:', error)
      setError('Er is een fout opgetreden bij het laden van de groep')
    } finally {
      setLoading(false)
    }
  }

  const filteredPilgrims = pilgrims.filter(pilgrim =>
    pilgrim.voornaam.toLowerCase().includes(searchTerm.toLowerCase()) ||
    pilgrim.achternaam.toLowerCase().includes(searchTerm.toLowerCase())
  )

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
        <div className="p-8">
          <div className="max-w-7xl mx-auto">
            <div className="animate-pulse">
              <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
              <div className="bg-white rounded-lg shadow p-6">
                <div className="h-4 bg-gray-200 rounded w-1/2 mb-4"></div>
                <div className="h-4 bg-gray-200 rounded w-1/3"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
        <div className="p-8">
          <div className="max-w-7xl mx-auto">
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-red-600">{error}</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!group) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
        <div className="p-8">
          <div className="max-w-7xl mx-auto">
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <p className="text-yellow-600">Groep niet gevonden</p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader />
      
      <div className="p-8">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold text-gray-800">{group.group_name}</h1>
              <img src="/edit-icon.png" alt="Edit" className="w-5 h-5 cursor-pointer" />
            </div>
          </div>

          {/* Group Information */}
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <h3 className="text-sm font-semibold text-gray-600 mb-2">Groepsnaam</h3>
                <p className="text-lg text-gray-800">{group.group_name}</p>
              </div>
              
              <div>
                <h3 className="text-sm font-semibold text-gray-600 mb-2">Begeleider</h3>
                <p className="text-lg text-gray-800">
                  {group.guide ? `${group.guide.voornaam} ${group.guide.achternaam}` : 'Geen begeleider toegewezen'}
                </p>
              </div>
              
              <div>
                <h3 className="text-sm font-semibold text-gray-600 mb-2">Aantal pelgrims</h3>
                <div className="bg-yellow-100 text-yellow-800 px-4 py-2 rounded-lg inline-block">
                  <span className="text-2xl font-bold">{pilgrims.length}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Pilgrims Section */}
          <div className="bg-white rounded-lg shadow">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-gray-800">Pelgrims</h2>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Zoeken"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-4 pr-10 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
                  />
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                    <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-6">
              {filteredPilgrims.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-gray-500">
                    {searchTerm ? 'Geen pelgrims gevonden voor deze zoekterm' : 'Geen pelgrims in deze groep'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="text-left py-3 px-4 font-semibold text-gray-600">Voornaam</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-600">Achternaam</th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-600">Groep</th>
                        <th className="text-right py-3 px-4 font-semibold text-gray-600">Acties</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPilgrims.map((pilgrim) => (
                        <tr key={pilgrim.id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="py-4 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center">
                                <span className="text-sm font-medium text-gray-600">
                                  {pilgrim.voornaam.charAt(0)}
                                </span>
                              </div>
                              <span className="text-gray-800">{pilgrim.voornaam}</span>
                            </div>
                          </td>
                          <td className="py-4 px-4 text-gray-800">{pilgrim.achternaam}</td>
                          <td className="py-4 px-4 text-gray-800">{group.group_name}</td>
                          <td className="py-4 px-4 text-right">
                            <button
                              onClick={() => router.push(`/dashboard/organisator/pelgrims/${pilgrim.id}`)}
                              className="text-yellow-500 hover:text-yellow-600 transition-colors"
                            >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                              </svg>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
