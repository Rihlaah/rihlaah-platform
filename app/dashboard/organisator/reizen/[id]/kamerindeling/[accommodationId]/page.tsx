'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, tripService, roomAvailabilityService, roomAssignmentService } from '@/lib/database'
import type { TripWithDetails, RoomAvailability, RoomAssignment, Pilgrim } from '@/lib/types'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import StandardModal from '@/components/ui/StandardModal'
import ConfirmationModal from '@/components/ui/ConfirmationModal'

export default function RoomManagementPage() {
  const params = useParams()
  const router = useRouter()
  const tripId = params.id as string
  const accommodationId = params.accommodationId as string

  const [user, setUser] = useState<any>(null)
  const [trip, setTrip] = useState<TripWithDetails | null>(null)
  const [accommodation, setAccommodation] = useState<any>(null)
  const [rooms, setRooms] = useState<RoomAvailability[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'availability' | 'assignment'>('availability')
  
  // Room availability states
  const [showAddRoomModal, setShowAddRoomModal] = useState(false)
  const [editingRoom, setEditingRoom] = useState<RoomAvailability | null>(null)
  const [roomForm, setRoomForm] = useState({
    room_number: '',
    room_type: 'Single',
    max_occupancy: 1
  })
  
  // Room assignment states
  const [selectedRoom, setSelectedRoom] = useState<RoomAvailability | null>(null)
  const [showAssignModal, setShowAssignModal] = useState(false)
  const [availablePilgrims, setAvailablePilgrims] = useState<Pilgrim[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [assigningPilgrim, setAssigningPilgrim] = useState<string | null>(null)
  const [removingAssignment, setRemovingAssignment] = useState<string | null>(null)
  const [assignmentToRemove, setAssignmentToRemove] = useState<{ id: string, pilgrimName: string } | null>(null)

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
      loadData()
    }
  }, [user, tripId, accommodationId])

  const loadData = async () => {
    try {
      setLoading(true)
      setError(null)

      // Load trip data
      const tripData = await tripService.getWithDetails(tripId)
      setTrip(tripData)

      // Find the specific accommodation
      const accommodationData = tripData.accommodations?.find(acc => acc.id === accommodationId)
      if (!accommodationData) {
        setError('Accommodatie niet gevonden')
        return
      }
      setAccommodation(accommodationData)

      // Load room availability
      await loadRoomAvailability()
    } catch (error) {
      console.error('Error loading data:', error)
      setError('Er is een fout opgetreden bij het laden van de gegevens')
    } finally {
      setLoading(false)
    }
  }

  const loadRoomAvailability = async () => {
    try {
      const roomsData = await roomAvailabilityService.getByAccommodationId(accommodationId)
      setRooms(roomsData)
    } catch (error) {
      console.error('Error loading room availability:', error)
      setError('Er is een fout opgetreden bij het laden van de kamerbeschikbaarheid')
    }
  }

  const handleAddRoom = () => {
    setRoomForm({
      room_number: '',
      room_type: 'Single',
      max_occupancy: 1
    })
    setEditingRoom(null)
    setShowAddRoomModal(true)
  }

  const handleEditRoom = (room: RoomAvailability) => {
    setRoomForm({
      room_number: room.room_number,
      room_type: room.room_type,
      max_occupancy: room.max_occupancy
    })
    setEditingRoom(room)
    setShowAddRoomModal(true)
  }

  const handleSaveRoom = async () => {
    try {
      if (editingRoom) {
        await roomAvailabilityService.update(editingRoom.id, roomForm)
      } else {
        await roomAvailabilityService.create({
          accommodation_id: accommodationId,
          ...roomForm
        })
      }
      
      setShowAddRoomModal(false)
      await loadRoomAvailability()
    } catch (error) {
      console.error('Error saving room:', error)
      setError('Er is een fout opgetreden bij het opslaan van de kamer')
    }
  }

  const handleDeleteRoom = async (roomId: string) => {
    try {
      await roomAvailabilityService.delete(roomId)
      await loadRoomAvailability()
    } catch (error) {
      console.error('Error deleting room:', error)
      setError('Er is een fout opgetreden bij het verwijderen van de kamer')
    }
  }

  const handleAssignPilgrim = async (room: RoomAvailability) => {
    setSelectedRoom(room)
    setShowAssignModal(true)
    
    try {
      const pilgrims = await roomAssignmentService.getAvailablePilgrims(accommodationId, tripId)
      setAvailablePilgrims(pilgrims)
    } catch (error) {
      console.error('Error loading available pilgrims:', error)
      setError('Er is een fout opgetreden bij het laden van beschikbare pelgrims')
    }
  }

  const handleAssignPilgrimToRoom = async (pilgrimId: string) => {
    if (!selectedRoom) return

    try {
      setAssigningPilgrim(pilgrimId)
      await roomAssignmentService.assignPilgrim({
        room_availability_id: selectedRoom.id,
        pilgrim_id: pilgrimId,
        assigned_by: user?.id
      })
      
      setShowAssignModal(false)
      await loadRoomAvailability()
    } catch (error) {
      console.error('Error assigning pilgrim to room:', error)
      setError('Er is een fout opgetreden bij het toewijzen van de pelgrim aan de kamer')
    } finally {
      setAssigningPilgrim(null)
    }
  }

  const handleRemoveAssignment = (assignmentId: string, pilgrimName: string) => {
    setAssignmentToRemove({ id: assignmentId, pilgrimName })
  }

  const handleConfirmRemoveAssignment = async () => {
    if (!assignmentToRemove) return

    try {
      setRemovingAssignment(assignmentToRemove.id)
      await roomAssignmentService.removePilgrim(assignmentToRemove.id)
      setAssignmentToRemove(null)
      await loadRoomAvailability()
    } catch (error) {
      console.error('Error removing assignment:', error)
      setError('Er is een fout opgetreden bij het verwijderen van de toewijzing')
    } finally {
      setRemovingAssignment(null)
    }
  }

  const handleCancelRemoveAssignment = () => {
    setAssignmentToRemove(null)
  }

  const filteredPilgrims = availablePilgrims.filter(pilgrim =>
    pilgrim.voornaam.toLowerCase().includes(searchQuery.toLowerCase()) ||
    pilgrim.achternaam.toLowerCase().includes(searchQuery.toLowerCase())
  )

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
            <button
              onClick={() => router.back()}
              className="mt-4 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors"
            >
              Terug
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="reizen" />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <button
            onClick={() => router.back()}
            className="text-yellow-400 hover:text-yellow-500 mb-4 flex items-center"
          >
            <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Terug naar reis
          </button>
          
          <h1 className="text-3xl font-bold text-yellow-400 mb-2">
            {accommodation?.hotel_name}
          </h1>
          <p className="text-gray-600 text-lg">
            Check-in: {accommodation?.check_in_date ? new Date(accommodation.check_in_date).toLocaleDateString('nl-NL') : ''}
          </p>
          <p className="text-gray-600 text-lg">
            Check-out: {accommodation?.check_out_date ? new Date(accommodation.check_out_date).toLocaleDateString('nl-NL') : ''}
          </p>
        </div>

        {/* Tabs */}
        <div className="mb-6">
          <div className="border-b border-gray-200">
            <nav className="-mb-px flex space-x-8">
              <button
                onClick={() => setActiveTab('availability')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'availability'
                    ? 'border-yellow-400 text-yellow-400'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Kamerbeschikbaarheid
              </button>
              <button
                onClick={() => setActiveTab('assignment')}
                className={`py-2 px-1 border-b-2 font-medium text-sm ${
                  activeTab === 'assignment'
                    ? 'border-yellow-400 text-yellow-400'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                Kamerindeling
              </button>
            </nav>
          </div>
        </div>

        {/* Content */}
        {activeTab === 'availability' ? (
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-gray-800">Kamerbeschikbaarheid</h2>
              <button
                onClick={handleAddRoom}
                className="bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors"
              >
                Kamer toevoegen
              </button>
            </div>

            {rooms.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-gray-500 text-lg">Er zijn nog geen kamers ingevoerd</p>
                <p className="text-gray-400 mt-2">Voeg kamers toe om te beginnen met de kamerindeling</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {rooms.map((room) => (
                  <div key={room.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-semibold text-gray-800">Kamer {room.room_number}</h3>
                      <div className="flex space-x-2">
                        <button
                          onClick={() => handleEditRoom(room)}
                          className="text-yellow-400 hover:text-yellow-500"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                          </svg>
                        </button>
                        <button
                          onClick={() => handleDeleteRoom(room.id)}
                          className="text-red-400 hover:text-red-500"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm text-gray-600">
                        <span className="font-medium">Type:</span> {room.room_type}
                      </p>
                      <p className="text-sm text-gray-600">
                        <span className="font-medium">Max bezetting:</span> {room.max_occupancy}
                      </p>
                      <p className="text-sm text-gray-600">
                        <span className="font-medium">Status:</span> 
                        <span className={`ml-1 ${room.is_available ? 'text-green-600' : 'text-red-600'}`}>
                          {room.is_available ? 'Beschikbaar' : 'Niet beschikbaar'}
                        </span>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-gray-800">Kamerindeling</h2>
              <div className="text-sm text-gray-600">
                {rooms.length} kamers beschikbaar
              </div>
            </div>

            {rooms.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-gray-500 text-lg">Voeg eerst kamers toe in de kamerbeschikbaarheid</p>
                <button
                  onClick={() => setActiveTab('availability')}
                  className="mt-4 bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors"
                >
                  Ga naar kamerbeschikbaarheid
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {rooms.map((room) => (
                  <div key={room.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-semibold text-gray-800">
                        Kamer {room.room_number} - {room.room_type}
                      </h3>
                      <button
                        onClick={() => handleAssignPilgrim(room)}
                        className="bg-yellow-400 text-gray-800 px-3 py-1 rounded-lg hover:bg-yellow-500 transition-colors text-sm"
                      >
                        Pelgrim toevoegen
                      </button>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {room.assignments?.map((assignment) => (
                        <div key={assignment.id} className="flex items-center justify-between bg-gray-50 rounded-lg p-3">
                          <div className="flex items-center space-x-3">
                            {assignment.pilgrim?.profielfoto_url ? (
                              <img 
                                src={assignment.pilgrim.profielfoto_url} 
                                alt={assignment.pilgrim.voornaam}
                                className="h-8 w-8 rounded-full object-cover"
                              />
                            ) : (
                              <div className="h-8 w-8 rounded-full bg-yellow-400 flex items-center justify-center">
                                <span className="text-gray-800 font-semibold text-xs">
                                  {assignment.pilgrim?.voornaam?.charAt(0).toUpperCase()}
                                </span>
                              </div>
                            )}
                            <div>
                              <p className="text-sm font-medium text-gray-800">
                                {assignment.pilgrim?.voornaam} {assignment.pilgrim?.achternaam}
                              </p>
                              <p className="text-xs text-gray-600">{assignment.pilgrim?.email}</p>
                            </div>
                          </div>
                          <button
                            onClick={() => handleRemoveAssignment(assignment.id, `${assignment.pilgrim?.voornaam} ${assignment.pilgrim?.achternaam}`)}
                            className="text-red-400 hover:text-red-500"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>
                      ))}
                      
                      {(!room.assignments || room.assignments.length === 0) && (
                        <div className="col-span-full text-center py-4 text-gray-500">
                          Geen pelgrims toegewezen aan deze kamer
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Add/Edit Room Modal */}
        <StandardModal
          isOpen={showAddRoomModal}
          onClose={() => setShowAddRoomModal(false)}
          title={editingRoom ? 'Kamer bewerken' : 'Kamer toevoegen'}
        >
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Kamernummer
              </label>
              <input
                type="text"
                value={roomForm.room_number}
                onChange={(e) => setRoomForm({ ...roomForm, room_number: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                placeholder="Bijv. 101, A1, etc."
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Kamertype
              </label>
              <select
                value={roomForm.room_type}
                onChange={(e) => setRoomForm({ ...roomForm, room_type: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
              >
                <option value="Single">Single</option>
                <option value="Double">Double</option>
                <option value="Triple">Triple</option>
                <option value="Quad">Quad</option>
              </select>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Maximaal aantal personen
              </label>
              <input
                type="number"
                min="1"
                max="10"
                value={roomForm.max_occupancy}
                onChange={(e) => setRoomForm({ ...roomForm, max_occupancy: parseInt(e.target.value) })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
              />
            </div>
            
            <div className="flex justify-end space-x-3 pt-4">
              <button
                onClick={() => setShowAddRoomModal(false)}
                className="px-4 py-2 border border-yellow-400 text-yellow-400 rounded-lg hover:bg-yellow-50 transition-colors"
              >
                Annuleren
              </button>
              <button
                onClick={handleSaveRoom}
                className="px-4 py-2 bg-yellow-400 text-gray-800 rounded-lg hover:bg-yellow-500 transition-colors"
              >
                {editingRoom ? 'Bijwerken' : 'Toevoegen'}
              </button>
            </div>
          </div>
        </StandardModal>

        {/* Assign Pilgrim Modal */}
        <StandardModal
          isOpen={showAssignModal}
          onClose={() => setShowAssignModal(false)}
          title={`Pelgrim toevoegen aan Kamer ${selectedRoom?.room_number}`}
        >
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Zoeken
              </label>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                placeholder="Zoek op naam..."
              />
            </div>
            
            <div className="max-h-60 overflow-y-auto space-y-2">
              {filteredPilgrims.map((pilgrim) => (
                <div key={pilgrim.id} className="flex items-center justify-between p-3 border border-gray-200 rounded-lg">
                  <div className="flex items-center space-x-3">
                    {pilgrim.profielfoto_url ? (
                      <img 
                        src={pilgrim.profielfoto_url} 
                        alt={pilgrim.voornaam}
                        className="h-8 w-8 rounded-full object-cover"
                      />
                    ) : (
                      <div className="h-8 w-8 rounded-full bg-yellow-400 flex items-center justify-center">
                        <span className="text-gray-800 font-semibold text-xs">
                          {pilgrim.voornaam.charAt(0).toUpperCase()}
                        </span>
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-medium text-gray-800">
                        {pilgrim.voornaam} {pilgrim.achternaam}
                      </p>
                      <p className="text-xs text-gray-600">{pilgrim.email}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleAssignPilgrimToRoom(pilgrim.id)}
                    disabled={assigningPilgrim === pilgrim.id}
                    className="px-3 py-1 bg-yellow-400 text-gray-800 rounded-lg hover:bg-yellow-500 transition-colors text-sm disabled:opacity-50"
                  >
                    {assigningPilgrim === pilgrim.id ? 'Toevoegen...' : 'Toevoegen'}
                  </button>
                </div>
              ))}
              
              {filteredPilgrims.length === 0 && (
                <div className="text-center py-4 text-gray-500">
                  {searchQuery ? 'Geen pelgrims gevonden' : 'Geen beschikbare pelgrims'}
                </div>
              )}
            </div>
          </div>
        </StandardModal>

        {/* Remove Assignment Confirmation Modal */}
        <ConfirmationModal
          isOpen={!!assignmentToRemove}
          onClose={handleCancelRemoveAssignment}
          onConfirm={handleConfirmRemoveAssignment}
          title="Pelgrim uit kamer verwijderen"
          message={`Weet je zeker dat je ${assignmentToRemove?.pilgrimName} uit de kamer wilt verwijderen?`}
          confirmText="Verwijderen"
          cancelText="Annuleren"
          isLoading={!!removingAssignment}
        />
      </div>
    </div>
  )
}
