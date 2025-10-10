'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, tripService, roomAvailabilityService, roomAssignmentService } from '@/lib/database'
import type { TripWithDetails, RoomAvailability, RoomAssignment, Pilgrim } from '@/lib/types'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import StandardModal from '@/components/ui/StandardModal'
import ConfirmationModal from '@/components/ui/ConfirmationModal'
import InputField from '@/components/ui/InputField'
import SelectField from '@/components/ui/SelectField'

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
  const [editingAvailability, setEditingAvailability] = useState(false)
  const [editingAssignment, setEditingAssignment] = useState(false)
  
  // Room availability states
  const [showAddRoomModal, setShowAddRoomModal] = useState(false)
  const [editingRoom, setEditingRoom] = useState<RoomAvailability | null>(null)
  const [roomForm, setRoomForm] = useState({
    room_number: '',
    room_type: 'Single',
    max_occupancy: 1
  })
  
  // Room availability form states
  const [roomTypes, setRoomTypes] = useState([
    { type: '', quantity: '', remarks: '' },
    { type: '', quantity: '', remarks: '' },
    { type: '', quantity: '', remarks: '' }
  ])
  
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

  const handleEditAvailability = () => {
    setEditingAvailability(true)
  }

  const handleSaveAvailability = async () => {
    try {
      // Clear existing rooms first
      for (const room of rooms) {
        await roomAvailabilityService.delete(room.id)
      }

      // Create new rooms based on form data
      for (const roomType of roomTypes) {
        if (roomType.type && roomType.quantity) {
          const quantity = parseInt(roomType.quantity)
          for (let i = 1; i <= quantity; i++) {
            await roomAvailabilityService.create({
              accommodation_id: accommodationId,
              room_number: `${roomType.type}${i}`,
              room_type: roomType.type,
              max_occupancy: getMaxOccupancyForType(roomType.type)
            })
          }
        }
      }

      setEditingAvailability(false)
      await loadRoomAvailability()
    } catch (error) {
      console.error('Error saving room availability:', error)
      setError('Er is een fout opgetreden bij het opslaan van de kamerbeschikbaarheid')
    }
  }

  const handleCancelAvailability = () => {
    setEditingAvailability(false)
    setRoomTypes([
      { type: '', quantity: '', remarks: '' },
      { type: '', quantity: '', remarks: '' },
      { type: '', quantity: '', remarks: '' }
    ])
  }

  const handleAddRoomType = () => {
    setRoomTypes([...roomTypes, { type: '', quantity: '', remarks: '' }])
  }

  const handleRoomTypeChange = (index: number, field: string, value: string) => {
    const updated = [...roomTypes]
    updated[index] = { ...updated[index], [field]: value }
    setRoomTypes(updated)
  }

  const getMaxOccupancyForType = (type: string) => {
    switch (type) {
      case 'tweepersoons': return 2
      case 'driepersoons': return 3
      case 'vierpersoons': return 4
      default: return 1
    }
  }

  const roomTypeOptions = [
    { value: 'tweepersoons', label: 'Tweepersoons' },
    { value: 'driepersoons', label: 'Driepersoons' },
    { value: 'vierpersoons', label: 'Vierpersoons' }
  ]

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
          <h1 className="text-3xl font-bold text-yellow-400 mb-2">
            {accommodation?.hotel_name}
          </h1>
          <p className="text-gray-600 text-lg">
            <span className="font-bold">Check-in:</span> {accommodation?.check_in_date ? new Date(accommodation.check_in_date).toLocaleDateString('nl-NL') : ''}
          </p>
          <p className="text-gray-600 text-lg">
            <span className="font-bold">Check-out:</span> {accommodation?.check_out_date ? new Date(accommodation.check_out_date).toLocaleDateString('nl-NL') : ''}
          </p>
        </div>

        {/* Kamerbeschikbaarheid Section */}
        <div className="bg-white rounded-lg shadow p-6 mb-6">
          <div className="flex items-center mb-6">
            <h2 className="text-xl font-semibold text-gray-800">Kamerbeschikbaarheid</h2>
            <button
              onClick={handleEditAvailability}
              className="ml-2"
            >
              <img src="/Edit_icon.png" alt="Edit" className="w-[25px] h-[30px]" />
            </button>
          </div>

          {editingAvailability ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-4 mb-4">
                <div className="font-semibold text-gray-800">Kamertype</div>
                <div className="font-semibold text-gray-800">Aantal kamers</div>
                <div className="font-semibold text-gray-800">Opmerkingen</div>
              </div>
              
              {roomTypes.map((roomType, index) => (
                <div key={index} className="grid grid-cols-3 gap-4">
                  <SelectField
                    value={roomType.type}
                    onChange={(value) => handleRoomTypeChange(index, 'type', value)}
                    options={roomTypeOptions}
                    placeholder="Selecteer kamertype"
                  />
                  
                  <InputField
                    type="number"
                    min={0}
                    value={roomType.quantity}
                    onChange={(value) => handleRoomTypeChange(index, 'quantity', value)}
                    placeholder="Voer aantal in"
                  />
                  
                  <InputField
                    type="text"
                    value={roomType.remarks}
                    onChange={(value) => handleRoomTypeChange(index, 'remarks', value)}
                    placeholder="Opmerkingen"
                  />
                </div>
              ))}
              
              <div className="flex justify-between">
                <button
                  onClick={handleAddRoomType}
                  className="px-4 py-2 border border-yellow-400 text-yellow-400 rounded-lg hover:bg-yellow-50 transition-colors"
                >
                  + Kamertype
                </button>
                <div className="flex space-x-3">
                  <button
                    onClick={handleCancelAvailability}
                    className="px-4 py-2 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    Annuleren
                  </button>
                  <button
                    onClick={handleSaveAvailability}
                    className="px-4 py-2 bg-yellow-400 text-gray-800 rounded-lg hover:bg-yellow-500 transition-colors"
                  >
                    Opslaan
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-12">
              <p className="text-gray-500 text-lg">Er is nog geen kamerbeschikbaarheid ingevoerd. Voer deze in.</p>
            </div>
          )}
        </div>

        {/* Kamerindeling Section */}
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center">
              <h2 className="text-xl font-semibold text-gray-800">Kamerindeling</h2>
              {rooms.length > 0 && (
                <button
                  onClick={() => setEditingAssignment(true)}
                  className="ml-2"
                >
                  <img src="/Edit_icon.png" alt="Edit" className="w-[25px] h-[30px]" />
                </button>
              )}
            </div>
            {rooms.length > 0 && (
              <div className="relative">
                <InputField
                  type="text"
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="Zoeken"
                  className="pl-10 pr-4"
                />
                <svg className="absolute left-3 top-2.5 h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
            )}
          </div>

          {rooms.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-gray-500 text-lg">Er is nog geen kamerindeling uitgevoerd. Vul de kamerbeschikbaarheid in en laat vervolgens de kamerindeling starten.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {rooms.map((room) => (
                <div key={room.id} className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-4">
                      <div className="w-12 h-12 bg-yellow-100 rounded-lg flex items-center justify-center">
                        <span className="text-yellow-600 font-semibold text-lg">
                          {room.room_number}
                        </span>
                      </div>
                      <div>
                        <h3 className="font-semibold text-gray-800">{room.room_type}</h3>
                        <p className="text-sm text-gray-600">
                          Max. {room.max_occupancy} personen
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                        room.is_available 
                          ? 'bg-green-100 text-green-800' 
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {room.is_available ? 'Beschikbaar' : 'Bezet'}
                      </span>
                      {editingAssignment && (
                        <button
                          onClick={() => {
                            setSelectedRoom(room)
                            setShowAssignModal(true)
                          }}
                          className="px-3 py-1 bg-yellow-400 text-gray-800 rounded-lg hover:bg-yellow-500 transition-colors text-sm"
                        >
                          Toewijzen
                        </button>
                      )}
                    </div>
                  </div>
                  
                  {/* Show assigned pilgrims */}
                  {room.assignments && room.assignments.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-gray-100">
                      <h4 className="text-sm font-medium text-gray-700 mb-2">Toegewezen pelgrims:</h4>
                      <div className="space-y-2">
                        {room.assignments.map((assignment: any) => (
                          <div key={assignment.id} className="flex items-center justify-between">
                            <div className="flex items-center space-x-3">
                              {assignment.pilgrim?.profielfoto_url ? (
                                <img 
                                  src={assignment.pilgrim.profielfoto_url} 
                                  alt={`${assignment.pilgrim.voornaam} ${assignment.pilgrim.achternaam}`}
                                  className="w-8 h-8 rounded-full object-cover"
                                />
                              ) : (
                                <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center">
                                  <span className="text-gray-800 font-semibold text-xs">
                                    {assignment.pilgrim?.voornaam?.charAt(0)?.toUpperCase()}
                                  </span>
                                </div>
                              )}
                              <span className="text-sm text-gray-800">
                                {assignment.pilgrim?.voornaam} {assignment.pilgrim?.achternaam}
                              </span>
                            </div>
                            {editingAssignment && (
                              <button
                                onClick={() => {
                                  setAssignmentToRemove({
                                    id: assignment.id,
                                    pilgrimName: `${assignment.pilgrim?.voornaam} ${assignment.pilgrim?.achternaam}`
                                  })
                                }}
                                className="text-red-500 hover:text-red-700 text-sm"
                              >
                                Verwijderen
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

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
              <InputField
                type="text"
                value={roomForm.room_number}
                onChange={(value) => setRoomForm({ ...roomForm, room_number: value })}
                placeholder="Bijv. 101, A1, etc."
                className="w-full"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Kamertype
              </label>
              <SelectField
                value={roomForm.room_type}
                onChange={(value) => setRoomForm({ ...roomForm, room_type: value })}
                options={roomTypeOptions}
                className="w-full"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Maximaal aantal personen
              </label>
              <InputField
                type="number"
                min={1}
                max={10}
                value={roomForm.max_occupancy}
                onChange={(value) => setRoomForm({ ...roomForm, max_occupancy: parseInt(value) })}
                className="w-full"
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
              <InputField
                type="text"
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Zoek op naam..."
                className="w-full"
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
