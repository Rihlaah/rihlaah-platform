'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, groupService, tripService, guideService } from '@/lib/database'
import type { Group, Pilgrim, Guide, Trip } from '@/lib/types'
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
  
  // Edit mode states
  const [isEditing, setIsEditing] = useState(false)
  const [editGroupName, setEditGroupName] = useState('')
  const [editGuideId, setEditGuideId] = useState<string | null>(null)
  const [availableGuides, setAvailableGuides] = useState<Guide[]>([])
  const [availableGroups, setAvailableGroups] = useState<Group[]>([])
  const [trip, setTrip] = useState<Trip | null>(null)
  
  // Action states
  const [removingPilgrim, setRemovingPilgrim] = useState<string | null>(null)
  const [movingPilgrim, setMovingPilgrim] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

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

        const userData = await userService.getById(authUser.id)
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
      loadTripData()
    }
  }, [user, groupId])

  const loadGroup = async () => {
    try {
      setLoading(true)
      setError(null)

      const groupData = await groupService.getById(groupId)
      setGroup(groupData)
      setPilgrims(groupData.pilgrims || [])
      
      // Set edit values
      setEditGroupName(groupData.group_name)
      setEditGuideId(groupData.guide_id || null)
    } catch (error) {
      console.error('Error loading group:', error)
      setError('Er is een fout opgetreden bij het laden van de groep')
    } finally {
      setLoading(false)
    }
  }

  const loadTripData = async () => {
    try {
      // Load trip data
      const tripData = await tripService.getById(tripId)
      setTrip(tripData)
      
      // Load available guides for this organization
      const guides = await guideService.getByOrganisatieId(user.organisatie_id)
      setAvailableGuides(guides)
      
      // Load all groups for this trip
      const groups = await groupService.getByTripId(tripId)
      setAvailableGroups(groups)
    } catch (error) {
      console.error('Error loading trip data:', error)
    }
  }

  const filteredPilgrims = pilgrims.filter(pilgrim =>
    pilgrim.voornaam.toLowerCase().includes(searchTerm.toLowerCase()) ||
    pilgrim.achternaam.toLowerCase().includes(searchTerm.toLowerCase())
  )

  // Edit functions
  const handleEditClick = () => {
    setIsEditing(true)
  }

  const handleSaveChanges = async () => {
    if (!group) return
    
    try {
      setSaving(true)
      await groupService.update(groupId, {
        group_name: editGroupName,
        guide_id: editGuideId
      })
      
      // Reload group data
      await loadGroup()
      setIsEditing(false)
    } catch (error) {
      console.error('Error saving group:', error)
      setError('Er is een fout opgetreden bij het opslaan van de wijzigingen')
    } finally {
      setSaving(false)
    }
  }

  const handleCancelEdit = () => {
    setIsEditing(false)
    setEditGroupName(group?.group_name || '')
    setEditGuideId(group?.guide_id || null)
  }

  // Pilgrim management functions
  const handleRemovePilgrim = async (pilgrimId: string) => {
    try {
      setRemovingPilgrim(pilgrimId)
      await groupService.removePilgrimFromGroup(pilgrimId, groupId)
      
      // Reload group data
      await loadGroup()
    } catch (error) {
      console.error('Error removing pilgrim:', error)
      setError('Er is een fout opgetreden bij het verwijderen van de pelgrim')
    } finally {
      setRemovingPilgrim(null)
    }
  }

  const handleMovePilgrim = async (pilgrimId: string, targetGroupId: string) => {
    try {
      setMovingPilgrim(pilgrimId)
      
      // Check if target group has capacity
      const targetGroup = availableGroups.find(g => g.id === targetGroupId)
      if (!targetGroup) {
        setError('Doelgroep niet gevonden')
        return
      }
      
      const currentPilgrimCount = targetGroup.pilgrims?.length || 0
      const maxGroupSize = trip?.max_groepsgrootte || 15
      
      if (currentPilgrimCount >= maxGroupSize) {
        setError(`Groep ${targetGroup.group_name} is vol (${currentPilgrimCount}/${maxGroupSize}). Verwijder eerst een pelgrim uit deze groep.`)
        return
      }
      
      await groupService.movePilgrimToGroup(pilgrimId, groupId, targetGroupId)
      
      // Reload group data
      await loadGroup()
      await loadTripData() // Reload to get updated group data
    } catch (error) {
      console.error('Error moving pilgrim:', error)
      setError('Er is een fout opgetreden bij het verplaatsen van de pelgrim')
    } finally {
      setMovingPilgrim(null)
    }
  }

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
              <h1 className="text-3xl font-bold text-gray-800">
                {isEditing ? 'Groep bewerken' : group.group_name}
              </h1>
              {!isEditing && (
                <img 
                  src="/edit-icon-greybg.png" 
                  alt="Edit" 
                  className="w-5 h-5 cursor-pointer" 
                  onClick={handleEditClick}
                />
              )}
            </div>
          </div>

          {/* Group Information */}
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <h3 className="text-sm font-semibold text-gray-600 mb-2">Groepsnaam</h3>
                {isEditing ? (
                  <input
                    type="text"
                    value={editGroupName}
                    onChange={(e) => setEditGroupName(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
                  />
                ) : (
                  <p className="text-lg text-gray-800">{group.group_name}</p>
                )}
              </div>
              
              <div>
                <h3 className="text-sm font-semibold text-gray-600 mb-2">Begeleider</h3>
                {isEditing ? (
                  <select
                    value={editGuideId || ''}
                    onChange={(e) => setEditGuideId(e.target.value || null)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
                  >
                    <option value="">Geen begeleider</option>
                    {availableGuides.map((guide) => (
                      <option key={guide.id} value={guide.id}>
                        {guide.voornaam} {guide.achternaam}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="text-lg text-gray-800">
                    {group.guide ? `${group.guide.voornaam} ${group.guide.achternaam}` : 'Geen begeleider toegewezen'}
                  </p>
                )}
              </div>
              
              <div>
                <h3 className="text-sm font-semibold text-gray-600 mb-2">Aantal pelgrims</h3>
                <div className="inline-block">
                  <span className="text-2xl font-bold text-yellow-400">{pilgrims.length}</span>
                </div>
              </div>
            </div>
            
            {/* Edit buttons */}
            {isEditing && (
              <div className="flex justify-end gap-3 mt-6 pt-6 border-t border-gray-200">
                <button
                  onClick={handleCancelEdit}
                  disabled={saving}
                  className="px-4 py-2 border border-yellow-400 text-yellow-400 rounded-lg hover:bg-yellow-50 transition-colors disabled:opacity-50"
                >
                  Annuleren
                </button>
                <button
                  onClick={handleSaveChanges}
                  disabled={saving}
                  className="px-4 py-2 bg-yellow-400 text-white rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50"
                >
                  {saving ? 'Opslaan...' : 'Opslaan'}
                </button>
              </div>
            )}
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
                  <table className="w-full table-fixed">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="w-1/5 flex justify-center items-center py-3 px-4 font-semibold text-gray-600"></th>
                        <th className="w-1/5 flex justify-center items-center py-3 px-4 font-semibold text-gray-600">Voornaam</th>
                        <th className="w-1/5 flex justify-center items-center py-3 px-4 font-semibold text-gray-600">Achternaam</th>
                        <th className="w-1/5 flex justify-center items-center py-3 px-4 font-semibold text-gray-600">Groep</th>
                        <th className="w-1/5 flex justify-center items-center py-3 px-4 font-semibold text-gray-600">
                          {isEditing ? 'Acties' : ''}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredPilgrims.map((pilgrim) => (
                        <tr key={pilgrim.id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="w-1/5 py-4 px-4 flex justify-center items-center">
                            <div className="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center">
                              <span className="text-sm font-medium text-gray-600">
                                {pilgrim.voornaam.charAt(0)}
                              </span>
                            </div>
                          </td>
                          <td className="w-1/5 py-4 px-4 text-gray-800 flex justify-center items-center">{pilgrim.voornaam}</td>
                          <td className="w-1/5 py-4 px-4 text-gray-800 flex justify-center items-center">{pilgrim.achternaam}</td>
                          <td className="w-1/5 py-4 px-4 flex justify-center items-center">
                            {isEditing ? (
                              <select
                                value={group.id}
                                onChange={(e) => handleMovePilgrim(pilgrim.id, e.target.value)}
                                disabled={movingPilgrim === pilgrim.id}
                                className="px-2 py-1 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-yellow-500 focus:border-transparent disabled:opacity-50"
                              >
                                {availableGroups.map((g) => (
                                  <option key={g.id} value={g.id}>
                                    {g.group_name} ({g.pilgrims?.length || 0}/{trip?.max_groepsgrootte || 15})
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-gray-800">{group.group_name}</span>
                            )}
                          </td>
                          <td className="w-1/5 py-4 px-4 flex justify-center items-center">
                            <div className="flex items-center justify-center gap-2">
                              {isEditing && (
                                <button
                                  onClick={() => handleRemovePilgrim(pilgrim.id)}
                                  disabled={removingPilgrim === pilgrim.id}
                                  className="px-3 py-1 text-xs border border-red-500 text-red-500 rounded hover:bg-red-50 transition-colors disabled:opacity-50"
                                >
                                  {removingPilgrim === pilgrim.id ? 'Verwijderen...' : 'Verwijder'}
                                </button>
                              )}
                              <button
                                onClick={() => router.push(`/dashboard/organisator/pelgrims/${pilgrim.id}`)}
                                className="text-yellow-500 hover:text-yellow-600 transition-colors"
                              >
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                </svg>
                              </button>
                            </div>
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
