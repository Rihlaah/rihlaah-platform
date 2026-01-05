'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, groupService, tripService, guideService } from '@/lib/database'
import type { Group, Pilgrim, Guide, Trip } from '@/lib/types'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import PageContainer from '@/components/ui/PageContainer'
import PageTitle from '@/components/ui/PageTitle'
import SectionTitle from '@/components/ui/SectionTitle'
import DataField from '@/components/ui/DataField'
import EditButton from '@/components/ui/EditButton'
import StandardModal from '@/components/ui/StandardModal'
import ConfirmationModal from '@/components/ui/ConfirmationModal'

export default function GroupDetailPage() {
  const params = useParams()
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [group, setGroup] = useState<Group | null>(null)
  const [pilgrims, setPilgrims] = useState<Pilgrim[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [sortField, setSortField] = useState<'voornaam' | 'achternaam'>('voornaam')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  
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
  
  // Add pilgrim states
  const [showAddPilgrimModal, setShowAddPilgrimModal] = useState(false)
  const [availablePilgrims, setAvailablePilgrims] = useState<Pilgrim[]>([])
  const [addingPilgrim, setAddingPilgrim] = useState<string | null>(null)
  const [showRemoveConfirmModal, setShowRemoveConfirmModal] = useState(false)
  const [pilgrimToRemove, setPilgrimToRemove] = useState<{ id: string; name: string } | null>(null)
  const [showDeleteGroupModal, setShowDeleteGroupModal] = useState(false)
  const [deletingGroup, setDeletingGroup] = useState(false)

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
        const { hasRole } = await import('@/lib/roleUtils')
        if (!userData || !hasRole(userData.role, 'organisator')) {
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
      
      // Load available pilgrims (not assigned to any group)
      await loadAvailablePilgrims()
    } catch (error) {
      console.error('Error loading trip data:', error)
    }
  }

  const loadAvailablePilgrims = async () => {
    try {
      // Get all pilgrims for this trip
      const tripData = await tripService.getWithDetails(tripId)
      const allPilgrims = tripData.pilgrims || []
      
      // Get all groups for this trip to check assignments
      const groups = await groupService.getByTripId(tripId)
      
      // Get pilgrims already assigned to groups
      const assignedPilgrimIds = new Set()
      groups.forEach(group => {
        group.pilgrims?.forEach((pilgrim: any) => {
          assignedPilgrimIds.add(pilgrim.id)
        })
      })
      
      // Filter out already assigned pilgrims
      const available = allPilgrims.filter(pilgrim => !assignedPilgrimIds.has(pilgrim.id))
      setAvailablePilgrims(available)
    } catch (error) {
      console.error('Error loading available pilgrims:', error)
    }
  }

  const filteredPilgrims = pilgrims.filter(pilgrim => {
    if (!searchTerm.trim()) {
      return true // Show all pilgrims if search is empty
    }
    
    const search = searchTerm.toLowerCase().trim()
    const voornaam = (pilgrim.voornaam || '').toLowerCase().trim()
    const achternaam = (pilgrim.achternaam || '').toLowerCase().trim()
    
    // Search only in voornaam and achternaam - must start with search term
    return voornaam.startsWith(search) || 
           achternaam.startsWith(search)
  })

  // Sorting function
  const handleSort = (field: 'voornaam' | 'achternaam') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection('asc')
    }
  }

  // Get sort icon for column headers
  const getSortIcon = (field: 'voornaam' | 'achternaam') => {
    if (sortField !== field) {
      return (
        <svg className="w-4 h-4 text-gray-400 inline-block ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
        </svg>
      )
    }
    
    return sortDirection === 'asc' ? (
      <svg className="w-4 h-4 text-gray-600 inline-block ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
      </svg>
    ) : (
      <svg className="w-4 h-4 text-gray-600 inline-block ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
      </svg>
    )
  }

  // Sort pilgrims
  const sortedPilgrims = [...filteredPilgrims].sort((a, b) => {
    let aValue: string
    let bValue: string
    
    if (sortField === 'voornaam') {
      aValue = a.voornaam.toLowerCase()
      bValue = b.voornaam.toLowerCase()
    } else {
      aValue = a.achternaam.toLowerCase()
      bValue = b.achternaam.toLowerCase()
    }
    
    if (sortDirection === 'asc') {
      return aValue.localeCompare(bValue)
    } else {
      return bValue.localeCompare(aValue)
    }
  })

  // Edit functions
  const handleEditClick = () => {
    if (trip?.status === 'gearchiveerd') {
      setError('Groepen van gearchiveerde reizen kunnen niet worden bewerkt')
      return
    }
    setIsEditing(true)
  }

  const handleSaveChanges = async () => {
    if (!group) return
    
    if (trip?.status === 'gearchiveerd') {
      setError('Groepen van gearchiveerde reizen kunnen niet worden bewerkt')
      setIsEditing(false)
      return
    }
    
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
  const handleRemovePilgrimClick = (pilgrimId: string, pilgrimName: string) => {
    setPilgrimToRemove({ id: pilgrimId, name: pilgrimName })
    setShowRemoveConfirmModal(true)
  }

  const handleConfirmRemovePilgrim = async () => {
    if (!pilgrimToRemove) return
    
    try {
      setRemovingPilgrim(pilgrimToRemove.id)
      await groupService.removePilgrim(groupId, pilgrimToRemove.id)
      
      // Reload group data
      await loadGroup()
      setShowRemoveConfirmModal(false)
      setPilgrimToRemove(null)
    } catch (error) {
      console.error('Error removing pilgrim:', error)
      setError('Er is een fout opgetreden bij het verwijderen van de pelgrim')
    } finally {
      setRemovingPilgrim(null)
    }
  }

  const handleCancelRemovePilgrim = () => {
    setShowRemoveConfirmModal(false)
    setPilgrimToRemove(null)
  }

  // Group deletion functions
  const handleDeleteGroupClick = () => {
    setShowDeleteGroupModal(true)
  }

  const handleConfirmDeleteGroup = async () => {
    if (!group) return
    
    try {
      setDeletingGroup(true)
      
      // Remove all pilgrims from the group (but keep them in the trip)
      for (const pilgrim of pilgrims) {
        await groupService.removePilgrim(groupId, pilgrim.id)
      }
      
      // Delete the group itself
      await groupService.delete(groupId)
      
      // Redirect back to trip detail page
      router.push(`/dashboard/organisator/reizen/${tripId}`)
    } catch (error) {
      console.error('Error deleting group:', error)
      setError('Er is een fout opgetreden bij het verwijderen van de groep')
    } finally {
      setDeletingGroup(false)
      setShowDeleteGroupModal(false)
    }
  }

  const handleCancelDeleteGroup = () => {
    setShowDeleteGroupModal(false)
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

  // Add pilgrim functions
  const handleAddPilgrimClick = async () => {
    if (trip?.status === 'gearchiveerd') {
      setError('Pelgrims kunnen niet worden toegevoegd aan groepen van gearchiveerde reizen')
      return
    }
    await loadAvailablePilgrims()
    setShowAddPilgrimModal(true)
  }

  const handleAddPilgrimToGroup = async (pilgrimId: string) => {
    try {
      setAddingPilgrim(pilgrimId)
      
      // Check if group has capacity
      const currentPilgrimCount = pilgrims.length
      const maxGroupSize = trip?.max_groepsgrootte || 15
      
      if (currentPilgrimCount >= maxGroupSize) {
        setError(`Deze groep is vol (${currentPilgrimCount}/${maxGroupSize}). Verwijder eerst een pelgrim uit deze groep.`)
        return
      }
      
      await groupService.assignPilgrim(groupId, pilgrimId)
      
      // Reload group data and available pilgrims
      await loadGroup()
      await loadAvailablePilgrims()
    } catch (error) {
      console.error('Error adding pilgrim to group:', error)
      setError('Er is een fout opgetreden bij het toevoegen van de pelgrim')
    } finally {
      setAddingPilgrim(null)
    }
  }

  const handleCloseAddPilgrimModal = () => {
    setShowAddPilgrimModal(false)
    setAvailablePilgrims([])
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
        <PageContainer>
            <div className="animate-pulse">
              <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
              <div className="bg-white rounded-lg shadow p-6">
                <div className="h-4 bg-gray-200 rounded w-1/2 mb-4"></div>
                <div className="h-4 bg-gray-200 rounded w-1/3"></div>
              </div>
            </div>
        </PageContainer>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
        <PageContainer>
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-red-600">{error}</p>
            </div>
        </PageContainer>
      </div>
    )
  }

  if (!group) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
        <PageContainer>
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <p className="text-yellow-600">Groep niet gevonden</p>
            </div>
        </PageContainer>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader />
      
      <PageContainer>
          {/* Header */}
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
              <PageTitle 
                title={isEditing ? 'Groep bewerken' : group.group_name} 
                className="mb-0"
              />
              {!isEditing && trip?.status !== 'gearchiveerd' && (
                <EditButton onClick={handleEditClick} />
              )}
            </div>
          </div>

          {/* Group Information */}
          <div className="bg-white rounded-lg shadow p-6 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                {isEditing ? (
                  <>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Groepsnaam</label>
                    <input
                      type="text"
                      value={editGroupName}
                      onChange={(e) => setEditGroupName(e.target.value)}
                      className="w-full px-3 py-2 border-b-2 border-yellow-400 border-t-0 border-l-0 border-r-0 rounded-none focus:ring-0 focus:border-yellow-500 bg-transparent"
                    />
                  </>
                ) : (
                  <DataField label="Groepsnaam" value={group.group_name} />
                )}
              </div>
              
              <div>
                {isEditing ? (
                  <>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Begeleider</label>
                    <select
                      value={editGuideId || ''}
                      onChange={(e) => setEditGuideId(e.target.value || null)}
                      className="w-full px-3 py-2 border-b-2 border-yellow-400 border-t-0 border-l-0 border-r-0 rounded-none focus:ring-0 focus:border-yellow-500 bg-transparent"
                    >
                      <option value="">Geen begeleider</option>
                      {availableGuides.map((guide) => (
                        <option key={guide.id} value={guide.id}>
                          {guide.voornaam} {guide.achternaam}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <DataField 
                    label="Begeleider" 
                    value={group.guide ? `${group.guide.voornaam} ${group.guide.achternaam}` : 'Geen begeleider toegewezen'} 
                  />
                )}
              </div>
              
            </div>
            
            {/* Edit buttons */}
            {isEditing && (
              <div className="flex justify-between items-center mt-6 pt-6 border-t border-gray-200">
                <button
                  onClick={handleDeleteGroupClick}
                  disabled={saving || deletingGroup}
                  className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors disabled:opacity-50"
                >
                  {deletingGroup ? 'Verwijderen...' : 'Verwijder groep'}
                </button>
                <div className="flex gap-3">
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
              </div>
            )}
          </div>

          {/* Pilgrims Section */}
          <div className="bg-white rounded-lg shadow">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <SectionTitle 
                  title={`Pelgrims ${pilgrims && pilgrims.length > 0 ? `(${pilgrims.length})` : ''}`}
                  className="mb-0"
                />
                <div className="flex items-center gap-3">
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
                  {trip?.status !== 'gearchiveerd' && (
                    <button
                      onClick={handleAddPilgrimClick}
                      className="bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors"
                    >
                      Toevoegen
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="p-6">
              {filteredPilgrims.length === 0 ? (
                <div className="text-center py-8">
                  <p className="text-gray-500">
                    {searchTerm.trim() ? `Geen pelgrims gevonden die beginnen met "${searchTerm}"` : 'Geen pelgrims in deze groep'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-gray-200">
                        <th className="text-center py-3 px-4 font-semibold text-gray-600"></th>
                        <th 
                          className="text-left py-3 px-4 font-semibold text-gray-600 cursor-pointer hover:text-gray-800 select-none"
                          onClick={() => handleSort('voornaam')}
                        >
                          Voornaam
                          {getSortIcon('voornaam')}
                        </th>
                        <th 
                          className="text-left py-3 px-4 font-semibold text-gray-600 cursor-pointer hover:text-gray-800 select-none"
                          onClick={() => handleSort('achternaam')}
                        >
                          Achternaam
                          {getSortIcon('achternaam')}
                        </th>
                        <th className="text-left py-3 px-4 font-semibold text-gray-600">Groep</th>
                        <th className="text-right py-3 px-4 font-semibold text-gray-600"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedPilgrims.map((pilgrim) => (
                        <tr key={pilgrim.id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="py-4 px-4 text-center">
                            <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto">
                              <span className="text-gray-800 font-semibold text-sm">
                                {pilgrim.voornaam.charAt(0).toUpperCase()}
                              </span>
                            </div>
                          </td>
                          <td className="py-4 px-4 text-gray-800">{pilgrim.voornaam}</td>
                          <td className="py-4 px-4 text-gray-800">{pilgrim.achternaam}</td>
                          <td className="py-4 px-4">
                            {isEditing ? (
                              <select
                                value={group.id}
                                onChange={(e) => handleMovePilgrim(pilgrim.id, e.target.value)}
                                disabled={movingPilgrim === pilgrim.id}
                                className="w-full px-2 py-1 border-b-2 border-yellow-400 border-t-0 border-l-0 border-r-0 rounded-none text-base focus:ring-0 focus:border-yellow-500 bg-transparent disabled:opacity-50"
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
                          <td className="py-4 px-4 text-right">
                            <div className="flex items-center justify-end gap-8">
                              {isEditing && (
                                <button
                                  onClick={() => handleRemovePilgrimClick(pilgrim.id, `${pilgrim.voornaam} ${pilgrim.achternaam}`)}
                                  disabled={removingPilgrim === pilgrim.id}
                                  className="px-3 py-1 text-base border border-red-500 text-red-500 rounded hover:bg-red-50 transition-colors disabled:opacity-50"
                                >
                                  {removingPilgrim === pilgrim.id ? 'Verwijderen...' : 'Verwijder'}
                                </button>
                              )}
                              <button
                                onClick={() => router.push(`/dashboard/organisator/pelgrims/${pilgrim.id}`)}
                                className="text-yellow-500 hover:text-yellow-600 transition-colors"
                              >
                                <img 
                                  src="/Arrow_icon.png" 
                                  alt="Navigate" 
                                  className="w-[40px] h-[40px]"
                                />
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
      </PageContainer>

      {/* Add Pilgrim Modal */}
      <StandardModal
        isOpen={showAddPilgrimModal}
        title="Pelgrim toevoegen aan groep"
        onClose={handleCloseAddPilgrimModal}
        showCloseButton={false}
      >
        {availablePilgrims.length === 0 ? (
          <p className="text-gray-800 text-center text-lg">
            Alle pelgrims zijn al toegewezen aan een groep.
          </p>
        ) : (
          <div className="space-y-4 max-h-[400px] overflow-y-auto">
            {availablePilgrims.map((pilgrim) => (
              <div
                key={pilgrim.id}
                className="flex items-center justify-between p-4 border border-gray-200 rounded-lg"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-yellow-400 rounded-full flex items-center justify-center">
                    <span className="text-gray-800 font-semibold text-sm">
                      {pilgrim.voornaam.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <div>
                    <p className="font-medium text-gray-800">
                      {pilgrim.voornaam} {pilgrim.achternaam}
                    </p>
                    <p className="text-sm text-gray-500">{pilgrim.email}</p>
                  </div>
                </div>
                <button
                  onClick={() => handleAddPilgrimToGroup(pilgrim.id)}
                  disabled={addingPilgrim === pilgrim.id}
                  className="bg-yellow-500 text-white px-4 py-2 rounded-lg hover:bg-yellow-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {addingPilgrim === pilgrim.id ? 'Toevoegen...' : 'Toevoegen'}
                </button>
              </div>
            ))}
          </div>
        )}
      </StandardModal>

      {/* Remove Pilgrim Confirmation Modal */}
      <ConfirmationModal
        isOpen={showRemoveConfirmModal}
        title="Pelgrim verwijderen uit groep"
        message={`Weet je zeker dat je ${pilgrimToRemove?.name} uit deze groep wilt verwijderen?`}
        confirmButtonText="Verwijderen"
        cancelButtonText="Annuleren"
        onConfirm={handleConfirmRemovePilgrim}
        onCancel={handleCancelRemovePilgrim}
        isLoading={removingPilgrim !== null}
      />

      {/* Delete Group Confirmation Modal */}
      <ConfirmationModal
        isOpen={showDeleteGroupModal}
        title="Groep verwijderen"
        message={`Weet je zeker dat je de groep "${group?.group_name}" wilt verwijderen? Alle pelgrims worden uit de groep verwijderd maar blijven wel in de reis.`}
        confirmButtonText="Verwijderen"
        cancelButtonText="Annuleren"
        onConfirm={handleConfirmDeleteGroup}
        onCancel={handleCancelDeleteGroup}
        isLoading={deletingGroup}
      />
    </div>
  )
}
