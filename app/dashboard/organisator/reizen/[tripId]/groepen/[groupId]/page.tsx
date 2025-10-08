'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, groupService, guideService } from '@/lib/database'
import type { Group, Guide } from '@/lib/types'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'

export default function GroupDetailPage() {
  const params = useParams()
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [group, setGroup] = useState<Group | null>(null)
  const [guides, setGuides] = useState<Guide[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editingSection, setEditingSection] = useState<string | null>(null)
  const [editData, setEditData] = useState<any>({})

  const tripId = params.tripId as string
  const groupId = params.groupId as string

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
      loadGroup()
      loadGuides()
    }
  }, [user, groupId])

  const loadGroup = async () => {
    try {
      const groupData = await groupService.getById(groupId)
      setGroup(groupData)
    } catch (error) {
      console.error('Error loading group:', error)
      setError('Er is een fout opgetreden bij het laden van de groep')
    }
  }

  const loadGuides = async () => {
    if (!user?.organisatie_id) return

    try {
      const guidesData = await guideService.getByOrganisatieId(user.organisatie_id)
      setGuides(guidesData)
    } catch (error) {
      console.error('Error loading guides:', error)
    }
  }

  const handleEditSection = (section: string) => {
    setEditingSection(section)
    setEditData({
      group_name: group?.group_name || '',
      guide_id: group?.guide_id || '',
      max_pilgrims: group?.max_pilgrims || 15
    })
  }

  const handleSaveSection = async (section: string) => {
    try {
      if (section === 'group-details') {
        await groupService.update(groupId, {
          group_name: editData.group_name,
          guide_id: editData.guide_id || null,
          max_pilgrims: editData.max_pilgrims
        })
      }

      setEditingSection(null)
      setEditData({})
      await loadGroup()
    } catch (error) {
      console.error('Error saving section:', error)
      setError('Er is een fout opgetreden bij het opslaan')
    }
  }

  const handleCancelEdit = () => {
    setEditingSection(null)
    setEditData({})
  }

  const formatDate = (dateString: string) => {
    if (!dateString) return '-'
    const date = new Date(dateString)
    return date.toLocaleDateString('nl-NL')
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="reizen" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex justify-center items-center h-64">
            <div className="text-lg text-gray-600">Laden...</div>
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

  if (!group) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="reizen" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900">Groep niet gevonden</h1>
            <p className="text-gray-600 mt-2">De gevraagde groep kon niet worden gevonden.</p>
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
          <div className="flex items-center space-x-3">
            <h1 className="text-3xl font-bold text-yellow-400">{group.group_name}</h1>
            {editingSection !== 'group-details' && (
              <button
                onClick={() => handleEditSection('group-details')}
                className="hover:opacity-80 transition-opacity"
              >
                <img src="/edit-icon.png" alt="Bewerken" className="w-5 h-5" />
              </button>
            )}
          </div>
          {editingSection === 'group-details' && (
            <div className="flex space-x-2 mt-4">
              <button
                onClick={handleCancelEdit}
                className="bg-white text-yellow-400 border border-yellow-400 px-4 py-2 rounded text-sm hover:bg-yellow-50 transition-colors"
              >
                Annuleer
              </button>
              <button
                onClick={() => handleSaveSection('group-details')}
                className="bg-yellow-400 text-gray-800 px-4 py-2 rounded text-sm hover:bg-yellow-500 transition-colors"
              >
                Opslaan
              </button>
            </div>
          )}
        </div>

        {/* Group Details */}
        <div className="bg-white rounded-lg shadow p-6 mb-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <p className="text-sm font-bold text-gray-900">Groepsnaam</p>
              {editingSection === 'group-details' ? (
                <input
                  type="text"
                  value={editData.group_name || ''}
                  onChange={(e) => setEditData({...editData, group_name: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              ) : (
                <p className="text-base text-gray-900">{group.group_name}</p>
              )}
            </div>
            <div>
              <p className="text-sm font-bold text-gray-900">Begeleider</p>
              {editingSection === 'group-details' ? (
                <select
                  value={editData.guide_id || ''}
                  onChange={(e) => setEditData({...editData, guide_id: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                >
                  <option value="">Geen begeleider</option>
                  {guides.map((guide) => (
                    <option key={guide.id} value={guide.id}>
                      {guide.voornaam} {guide.achternaam}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-base text-gray-900">
                  {group.guide ? `${group.guide.voornaam} ${group.guide.achternaam}` : 'Geen begeleider toegewezen'}
                </p>
              )}
            </div>
            <div>
              <p className="text-sm font-bold text-gray-900">Aantal pelgrims</p>
              {editingSection === 'group-details' ? (
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={editData.max_pilgrims || 15}
                  onChange={(e) => setEditData({...editData, max_pilgrims: parseInt(e.target.value)})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              ) : (
                <div className="flex items-center space-x-2">
                  <span className="text-base text-gray-900">{group.pilgrim_count || 0}</span>
                  <span className="text-sm text-gray-500">/ {group.max_pilgrims}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Pilgrims Section */}
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold text-gray-800">Pelgrims</h2>
            <div className="flex items-center space-x-4">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Zoeken"
                  className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
              </div>
            </div>
          </div>
          
          {group.pilgrims && group.pilgrims.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-center">
                <thead>
                  <tr className="text-sm text-gray-700 font-medium">
                    <th className="pb-4 w-16"></th>
                    <th className="pb-4">Voornaam</th>
                    <th className="pb-4">Achternaam</th>
                    <th className="pb-4">Groep</th>
                    <th className="pb-4 w-12"></th>
                  </tr>
                </thead>
                <tbody>
                  {group.pilgrims.map((pilgrim) => (
                    <tr key={pilgrim.id} className="border-b border-gray-100">
                      <td className="py-4">
                        <div className="flex justify-center">
                          {pilgrim.profielfoto_url ? (
                            <img 
                              src={pilgrim.profielfoto_url} 
                              alt={pilgrim.voornaam}
                              className="h-12 w-12 rounded-full object-cover"
                            />
                          ) : (
                            <div className="h-12 w-12 rounded-full bg-yellow-400 flex items-center justify-center">
                              <span className="text-gray-800 font-semibold text-lg">
                                {pilgrim.voornaam.charAt(0).toUpperCase()}
                              </span>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-4 text-base text-gray-900">{pilgrim.voornaam}</td>
                      <td className="py-4 text-base text-gray-900">{pilgrim.achternaam}</td>
                      <td className="py-4 text-base text-gray-900">{group.group_name}</td>
                      <td className="py-4">
                        <button
                          onClick={() => router.push(`/dashboard/organisator/pelgrims/${pilgrim.id}`)}
                          className="text-yellow-400 hover:text-yellow-500"
                        >
                          <svg className="h-5 w-5 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-gray-500 text-center py-8">
              Er zijn nog geen pelgrims toegewezen aan deze groep.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
