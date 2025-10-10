'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, tripService, roomTypeCountsService } from '@/lib/database'
import type { TripWithDetails, RoomTypeCount } from '@/lib/types'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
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
  const [roomTypeCounts, setRoomTypeCounts] = useState<RoomTypeCount[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editingAvailability, setEditingAvailability] = useState(false)
  
  // Room availability form states
  const [roomTypes, setRoomTypes] = useState([
    { type: '2-persoons', quantity: '', remarks: '' },
    { type: '3-persoons', quantity: '', remarks: '' },
    { type: '4-persoons', quantity: '', remarks: '' }
  ])
  

  // Room type options
  const roomTypeOptions = [
    { value: '2-persoons', label: '2-persoons' },
    { value: '3-persoons', label: '3-persoons' },
    { value: '4-persoons', label: '4-persoons' }
  ]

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

      // Load room type counts
      await loadRoomTypeCounts()
    } catch (error) {
      console.error('Error loading data:', error)
      setError('Er is een fout opgetreden bij het laden van de gegevens')
    } finally {
      setLoading(false)
    }
  }

  const loadRoomTypeCounts = async () => {
    try {
      const countsData = await roomTypeCountsService.getByAccommodationId(accommodationId)
      setRoomTypeCounts(countsData)
      
      // Update form with existing data
      if (countsData.length > 0) {
        const updatedRoomTypes = roomTypes.map(rt => {
          const existingCount = countsData.find(rc => rc.room_type === rt.type)
          return {
            ...rt,
            quantity: existingCount ? existingCount.count.toString() : '',
            remarks: existingCount?.remarks || ''
          }
        })
        setRoomTypes(updatedRoomTypes)
      }
    } catch (error) {
      console.error('Error loading room type counts:', error)
      setError('Er is een fout opgetreden bij het laden van de kamerbeschikbaarheid')
    }
  }





  const handleEditAvailability = () => {
    setEditingAvailability(true)
  }

  const handleSaveAvailability = async () => {
    try {
      // Prepare room type counts data
      const roomTypeCountsData = roomTypes
        .filter(rt => rt.type && rt.quantity && parseInt(rt.quantity) > 0)
        .map(rt => ({
          room_type: rt.type,
          count: parseInt(rt.quantity),
          remarks: rt.remarks || undefined
        }))

      // Save room type counts
      await roomTypeCountsService.upsert(accommodationId, roomTypeCountsData)

      setEditingAvailability(false)
      await loadRoomTypeCounts()
    } catch (error) {
      console.error('Error saving room availability:', error)
      setError('Er is een fout opgetreden bij het opslaan van de kamerbeschikbaarheid')
    }
  }

  const handleCancelAvailability = () => {
    setEditingAvailability(false)
    // Reset to original state
    setRoomTypes([
      { type: '2-persoons', quantity: '', remarks: '' },
      { type: '3-persoons', quantity: '', remarks: '' },
      { type: '4-persoons', quantity: '', remarks: '' }
    ])
    // Reload existing data
    loadRoomTypeCounts()
  }

  const handleAddRoomType = () => {
    setRoomTypes([...roomTypes, { type: '', quantity: '', remarks: '' }])
  }

  const handleRoomTypeChange = (index: number, field: 'type' | 'quantity' | 'remarks', value: string) => {
    const updatedRoomTypes = [...roomTypes]
    updatedRoomTypes[index] = { ...updatedRoomTypes[index], [field]: value }
    setRoomTypes(updatedRoomTypes)
  }


  const getMaxOccupancyForType = (type: string) => {
    switch (type) {
      case 'tweepersoons': return 2
      case 'driepersoons': return 3
      case 'vierpersoons': return 4
      default: return 1
    }
  }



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
            roomTypeCounts.length === 0 ? (
              <div className="text-center py-12">
                <p className="text-gray-500 text-lg">Er is nog geen kamerbeschikbaarheid ingevoerd. Voer deze in.</p>
              </div>
            ) : (
              <div className="space-y-4 mx-8">
                <div className="grid grid-cols-12 gap-4 mb-4">
                  <div className="col-span-4 font-semibold text-gray-800 text-center">Kamertype</div>
                  <div className="col-span-3 font-semibold text-gray-800 text-center">Aantal kamers</div>
                  <div className="col-span-5 font-semibold text-gray-800 text-center">Opmerkingen</div>
                </div>
                
                {roomTypeCounts.map((roomTypeCount) => (
                  <div key={roomTypeCount.id} className="grid grid-cols-12 gap-4 py-2 border-b border-gray-100">
                    <div className="col-span-4 text-gray-800 text-center">{roomTypeCount.room_type}</div>
                    <div className="col-span-3 text-gray-800 text-center">{roomTypeCount.count}</div>
                    <div className="col-span-5 text-gray-600 text-center">{roomTypeCount.remarks || '-'}</div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>

        {/* Kamerindeling Section */}
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center">
              <h2 className="text-xl font-semibold text-gray-800">Kamerindeling</h2>
              {roomTypeCounts.length > 0 && (
                <button
                  onClick={() => setEditingAssignment(true)}
                  className="ml-2"
                >
                  <img src="/Edit_icon.png" alt="Edit" className="w-[25px] h-[30px]" />
                </button>
              )}
            </div>
          </div>

          <div className="text-center py-12">
            <p className="text-gray-500 text-lg">Er is nog geen kamerindeling uitgevoerd. Vul de kamerbeschikbaarheid in en laat vervolgens de kamerindeling starten.</p>
          </div>
        </div>


      </div>
    </div>
  )
}
