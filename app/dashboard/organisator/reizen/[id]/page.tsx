'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, tripService, groupService, pilgrimService, roomAvailabilityService, roomAssignmentService, roomTypeCountsService } from '@/lib/database'
import type { TripWithDetails } from '@/lib/types'
import { airports, airlines, cities, getHotelsForCity } from '@/lib/travel-data'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import ConfirmationModal from '@/components/ui/ConfirmationModal'
import PilgrimImportModal from '@/components/ui/PilgrimImportModal'
import StandardModal from '@/components/ui/StandardModal'
import { getTripStatusColor, getTripStatusText } from '@/lib/trip-utils'
import PieChart from '@/components/PieChart'
import TripSchedule from '@/components/TripSchedule'

export default function TripDetailPage() {
  const params = useParams()
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [trip, setTrip] = useState<TripWithDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'reisinformatie' | 'statistieken'>('reisinformatie')
  const [accommodationData, setAccommodationData] = useState<{[key: string]: {roomTypeCounts: any[], roomAssignments: any[]}}>({})
  const [editingSection, setEditingSection] = useState<string | null>(null)
  const [editData, setEditData] = useState<any>({})
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [showImportModal, setShowImportModal] = useState(false)
  const [showAddPilgrimChoiceModal, setShowAddPilgrimChoiceModal] = useState(false)
  const [showManualAddModal, setShowManualAddModal] = useState(false)
  const [availablePilgrims, setAvailablePilgrims] = useState<any[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [addingPilgrim, setAddingPilgrim] = useState<string | null>(null)
  const [showRefreshGroupsModal, setShowRefreshGroupsModal] = useState(false)
  const [removingPilgrim, setRemovingPilgrim] = useState<string | null>(null)
  const [pilgrimToRemove, setPilgrimToRemove] = useState<{ id: string; name: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [refreshingGroups, setRefreshingGroups] = useState(false)
  const [creatingGroup, setCreatingGroup] = useState(false)
  
  // Accommodation deletion modal state
  const [showDeleteAccommodationModal, setShowDeleteAccommodationModal] = useState(false)
  const [accommodationsToDelete, setAccommodationsToDelete] = useState<string[]>([])
  const [deletedAccommodationIds, setDeletedAccommodationIds] = useState<string[]>([])
  
  // Room occupancy state
  const [roomOccupancyData, setRoomOccupancyData] = useState<any>(null)
  const [selectedAccommodationId, setSelectedAccommodationId] = useState<string | null>(null)
  const [loadingRoomOccupancy, setLoadingRoomOccupancy] = useState(false)
  const [medicalNeedsData, setMedicalNeedsData] = useState<any>(null)
  const [loadingMedicalNeeds, setLoadingMedicalNeeds] = useState(false)
  
  // Schedule state
  const [scheduleData, setScheduleData] = useState<any>(null)
  const [loadingSchedule, setLoadingSchedule] = useState(false)
  const [showScheduleOverwriteModal, setShowScheduleOverwriteModal] = useState(false)
  const [scheduleRefreshKey, setScheduleRefreshKey] = useState(0)
  
  // Sorting state for pilgrims table
  const [sortField, setSortField] = useState<'voornaam' | 'achternaam' | 'group_name'>('achternaam')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  
  // Pagination state for pilgrims table
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage] = useState(10)

  // Debounce state for trip settings
  const [pendingUpdates, setPendingUpdates] = useState<{[key: string]: number}>({})
  const [updateTimeout, setUpdateTimeout] = useState<NodeJS.Timeout | null>(null)
  
  
  // Get tripId from params (renamed from id to tripId for consistency)
  const tripId = params.id as string


  // Get sort icon for column headers
  const getSortIcon = (field: 'voornaam' | 'achternaam' | 'group_name') => {
    if (sortField !== field) {
      return (
        <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
        </svg>
      )
    }
    
    return sortDirection === 'asc' ? (
      <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
      </svg>
    ) : (
      <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
      </svg>
    )
  }

  // Helper function to get filtered pilgrims
  const getFilteredPilgrims = () => {
    if (!trip?.pilgrims) return []
    
    return trip.pilgrims.filter(pilgrim => {
      if (!searchQuery.trim()) return true
      
      const search = searchQuery.toLowerCase().trim()
      const voornaam = (pilgrim.voornaam || '').toLowerCase().trim()
      const achternaam = (pilgrim.achternaam || '').toLowerCase().trim()
      
      // Search only in voornaam and achternaam - must start with search term
      return voornaam.startsWith(search) || 
             achternaam.startsWith(search)
    })
  }

  // Pagination functions
  const getTotalPages = () => {
    const filteredPilgrims = getFilteredPilgrims()
    return Math.ceil(filteredPilgrims.length / itemsPerPage)
  }

  const getCurrentPagePilgrims = () => {
    // Get filtered pilgrims
    const filteredPilgrims = getFilteredPilgrims()
    
    // Then sort the filtered pilgrims
    const sortedPilgrims = [...filteredPilgrims].sort((a, b) => {
      let aValue: string
      let bValue: string
      
      switch (sortField) {
        case 'voornaam':
          aValue = a.voornaam || ''
          bValue = b.voornaam || ''
          break
        case 'achternaam':
          aValue = a.achternaam || ''
          bValue = b.achternaam || ''
          break
        case 'group_name':
          aValue = a.group_name || ''
          bValue = b.group_name || ''
          break
        default:
          aValue = a.achternaam || ''
          bValue = b.achternaam || ''
      }
      
      const comparison = aValue.localeCompare(bValue, 'nl', { numeric: true })
      return sortDirection === 'asc' ? comparison : -comparison
    })
    
    // Then paginate
    const startIndex = (currentPage - 1) * itemsPerPage
    const endIndex = startIndex + itemsPerPage
    return sortedPilgrims.slice(startIndex, endIndex)
  }

  const handlePageChange = (page: number) => {
    setCurrentPage(page)
  }

  const handlePreviousPage = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1)
    }
  }

  const handleNextPage = () => {
    if (currentPage < getTotalPages()) {
      setCurrentPage(currentPage + 1)
    }
  }

  // Reset to first page when sorting changes
  const handleSort = (field: 'voornaam' | 'achternaam' | 'group_name') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection('asc')
    }
    setCurrentPage(1) // Reset to first page when sorting changes
  }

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
    if (user && tripId) {
      loadTrip()
      fetchRoomOccupancyData()
      fetchMedicalNeedsData()
      fetchScheduleData()
    }
  }, [user, tripId])

  // Reset to first page when trip data changes
  useEffect(() => {
    setCurrentPage(1)
  }, [trip?.pilgrims])

  // Reset to first page when search query changes
  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery])

  // Load room data for accommodations
  useEffect(() => {
    const loadAccommodationData = async () => {
      if (trip?.accommodations) {
        const accommodationDataMap: {[key: string]: {roomTypeCounts: any[], roomAssignments: any[]}} = {}
        
        for (const accommodation of trip.accommodations) {
          try {
            const [roomTypeCounts, roomAssignments] = await Promise.all([
              roomTypeCountsService.getByAccommodationId(accommodation.id),
              roomAssignmentService.getByAccommodationId(accommodation.id)
            ])
            
            accommodationDataMap[accommodation.id] = {
              roomTypeCounts: roomTypeCounts || [],
              roomAssignments: roomAssignments || []
            }
          } catch (error) {
            console.error(`Error loading room data for accommodation ${accommodation.id}:`, error)
            accommodationDataMap[accommodation.id] = {
              roomTypeCounts: [],
              roomAssignments: []
            }
          }
        }
        
        setAccommodationData(accommodationDataMap)
      }
    }

    loadAccommodationData()
  }, [trip])

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (updateTimeout) {
        clearTimeout(updateTimeout)
      }
    }
  }, [updateTimeout])


  const loadTrip = async (suppressError: boolean = false) => {
    if (!params.id) return

    try {
      setLoading(true)
      if (!suppressError) {
        setError(null)
      }

      const tripData = await tripService.getWithDetails(tripId)
      setTrip(tripData)
    } catch (error) {
      console.error('Error loading trip:', error)
      if (!suppressError) {
        setError('Er is een fout opgetreden bij het laden van de reis')
      }
      throw error // Re-throw so calling code can handle it
    } finally {
      setLoading(false)
    }
  }

  // Fetch room occupancy data
  const fetchRoomOccupancyData = async () => {
    if (!tripId) return

    setLoadingRoomOccupancy(true)
    try {
      const response = await fetch(`/api/trips/${tripId}/room-occupancy`)
      const data = await response.json()

      if (data.success) {
        setRoomOccupancyData(data)
        // Set first accommodation as default if none selected
        if (!selectedAccommodationId && data.accommodations.length > 0) {
          setSelectedAccommodationId(data.accommodations[0].id)
        }
      } else {
        console.error('Failed to fetch room occupancy data:', data.error || 'Unknown error')
        // Set empty data to show "no data available" message
        setRoomOccupancyData({ accommodations: [] })
      }
    } catch (error) {
      console.error('Error fetching room occupancy data:', error)
      // Set empty data to show "no data available" message
      setRoomOccupancyData({ accommodations: [] })
    } finally {
      setLoadingRoomOccupancy(false)
    }
  }

  // Fetch medical needs data
  const fetchMedicalNeedsData = async () => {
    if (!tripId) return

    setLoadingMedicalNeeds(true)
    try {
      const response = await fetch(`/api/trips/${tripId}/medical-needs`)
      const data = await response.json()

      if (data.success) {
        setMedicalNeedsData(data)
      } else {
        console.error('Failed to fetch medical needs data:', data.error || 'Unknown error')
        setMedicalNeedsData(null)
      }
    } catch (error) {
      console.error('Error fetching medical needs data:', error)
      setMedicalNeedsData(null)
    } finally {
      setLoadingMedicalNeeds(false)
    }
  }

  const fetchScheduleData = async () => {
    if (!tripId) return

    setLoadingSchedule(true)
    try {
      const response = await fetch(`/api/trips/${tripId}/schedule`)
      const data = await response.json()

      if (data.activities) {
        setScheduleData(data.activities)
      } else {
        setScheduleData(null)
      }
    } catch (error) {
      console.error('Error fetching schedule data:', error)
      setScheduleData(null)
    } finally {
      setLoadingSchedule(false)
    }
  }

  const handleCreateSchedule = async () => {
    if (!tripId) return

    if (trip?.status === 'gearchiveerd') {
      setError('Reisschema van gearchiveerde reizen kan niet worden aangemaakt of bewerkt')
      return
    }

    setLoadingSchedule(true)
    try {
      const response = await fetch(`/api/trips/${tripId}/schedule`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ overwrite: false }),
      })

      const data = await response.json()

      if (response.status === 409 && data.hasExistingActivities) {
        // Show overwrite confirmation modal
        setShowScheduleOverwriteModal(true)
        return
      }

      if (data.success) {
        setScheduleData(data.activities)
        console.log('Reisschema succesvol aangemaakt!')
      } else {
        console.error('Failed to create schedule:', data.error)
      }
    } catch (error) {
      console.error('Error creating schedule:', error)
    } finally {
      setLoadingSchedule(false)
    }
  }

  const handleOverwriteSchedule = async () => {
    if (!tripId) return

    if (trip?.status === 'gearchiveerd') {
      setError('Reisschema van gearchiveerde reizen kan niet worden aangemaakt of bewerkt')
      setShowScheduleOverwriteModal(false)
      return
    }

    setLoadingSchedule(true)
    setShowScheduleOverwriteModal(false)
    
    try {
      const response = await fetch(`/api/trips/${tripId}/schedule`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ overwrite: true }),
      })

      const data = await response.json()

      if (data.success) {
        setScheduleData(data.activities)
        console.log('Reisschema succesvol overschreven!')
      } else {
        console.error('Failed to overwrite schedule:', data.error)
      }
    } catch (error) {
      console.error('Error overwriting schedule:', error)
    } finally {
      setLoadingSchedule(false)
    }
  }

  const handleRefreshSchedule = async () => {
    if (!tripId) return

    if (trip?.status === 'gearchiveerd') {
      setError('Reisschema van gearchiveerde reizen kan niet worden aangemaakt of bewerkt')
      return
    }

    setLoadingSchedule(true)
    try {
      const response = await fetch(`/api/trips/${tripId}/schedule`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ overwrite: true }),
      })

      const data = await response.json()

      if (data.success) {
        setScheduleData(data.activities)
        console.log('Reisschema succesvol bijgewerkt!')
        
        // Force refresh of the TripSchedule component by updating the key
        // This will cause the component to re-mount and fetch fresh data
        setScheduleRefreshKey(prev => prev + 1)
      } else {
        console.error('Failed to refresh schedule:', data.error)
      }
    } catch (error) {
      console.error('Error refreshing schedule:', error)
    } finally {
      setLoadingSchedule(false)
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    })
  }

  const formatTime = (timeString: string | null | undefined) => {
    if (!timeString) return '-'
    return timeString.substring(0, 5) // Remove seconds if present
  }

  const handleEditClick = (section: string) => {
    // Allow trip-basic edit mode for archived trips (so delete button is accessible)
    // But block other sections
    if (trip?.status === 'gearchiveerd' && section !== 'trip-basic') {
      setError('Deze reis is gearchiveerd en kan niet meer worden bewerkt')
      return
    }
    setEditingSection(section)
    if (section === 'trip-basic' && trip) {
      setEditData({
        reisnaam: trip.reisnaam,
        startdatum: trip.startdatum,
        einddatum: trip.einddatum,
        aantal_steden: trip.aantal_steden,
        accommodations: trip.accommodations.map(acc => ({
          id: acc.id,
          city: acc.city,
          hotel_name: acc.hotel_name,
          check_in_date: acc.check_in_date,
          check_out_date: acc.check_out_date,
          check_in_time: acc.check_in_time || '',
          check_out_time: acc.check_out_time || ''
        }))
      })
      // Reset deletion state
      setDeletedAccommodationIds([])
    } else if (section === 'vlucht' && trip) {
      setEditData({
        flights: trip.flights.map(flight => ({
          id: flight.id,
          flight_type: flight.flight_type,
          airline: flight.airline,
          flight_number: flight.flight_number,
          departure_time: flight.departure_time,
          departure_airport: flight.departure_airport,
          arrival_airport: flight.arrival_airport
        }))
      })
    } else if (section === 'verblijf' && trip) {
      setEditData({
        accommodations: trip.accommodations.map(acc => ({
          id: acc.id,
          city: acc.city,
          hotel_name: acc.hotel_name,
          check_in_date: acc.check_in_date,
          check_out_date: acc.check_out_date,
          check_in_time: acc.check_in_time || '',
          check_out_time: acc.check_out_time || ''
        }))
      })
    } else if (section === 'transport' && trip) {
      setEditData({
        transport: trip.transport.map(trans => ({
          id: trans.id,
          route_name: trans.route_name,
          transport_type: trans.transport_type,
          transport_date: trans.transport_date,
          transport_time: trans.transport_time
        }))
      })
    }
  }

  const handleSaveEdit = async () => {
    if (!trip || !editingSection) return

    try {
      if (editingSection === 'trip-basic') {
        // For archived trips, only allow updating startdatum and einddatum
        if (trip.status === 'gearchiveerd') {
          const updateData: any = {}
          
          // Only include fields that have actually changed
          if (editData.startdatum !== trip.startdatum) {
            updateData.startdatum = editData.startdatum
          }
          if (editData.einddatum !== trip.einddatum) {
            updateData.einddatum = editData.einddatum
          }
          
          // Block any other changes
          if (editData.reisnaam !== trip.reisnaam || editData.aantal_steden !== trip.aantal_steden) {
            setError('Voor gearchiveerde reizen kunnen alleen startdatum en einddatum worden gewijzigd')
            return
          }
          
          if (Object.keys(updateData).length === 0) {
            setError('Geen wijzigingen om op te slaan')
            return
          }
          
          await tripService.update(trip.id, updateData)
        } else {
          // Update trip basic info, but exclude accommodations from the update (handled separately)
          const { accommodations, ...tripUpdateData } = editData
          await tripService.update(trip.id, tripUpdateData)
          
          // Handle accommodations if aantal_steden was changed
          if (editData.accommodations) {
            // First, delete accommodations that were marked for deletion
            for (const accommodationId of deletedAccommodationIds) {
              await tripService.deleteAccommodation(accommodationId)
            }
            
            // Then update/create accommodations
            for (const accommodation of editData.accommodations) {
              // Check if this is a new accommodation (temporary ID starting with 'new-')
              if (accommodation.id && accommodation.id.startsWith('new-')) {
                // Always create new accommodation, even if empty (user can fill it later)
                // Use trip dates as defaults for date fields (database requires NOT NULL for these fields)
                const defaultCheckInDate = accommodation.check_in_date || editData.startdatum || trip?.startdatum || new Date().toISOString().split('T')[0]
                const defaultCheckOutDate = accommodation.check_out_date || editData.einddatum || trip?.einddatum || new Date().toISOString().split('T')[0]
                
                const accommodationData: any = {
                  city: accommodation.city || '',
                  hotel_name: accommodation.hotel_name || '',
                  check_in_date: defaultCheckInDate,
                  check_out_date: defaultCheckOutDate
                }
                
                // Optional fields
                if (accommodation.check_in_time) accommodationData.check_in_time = accommodation.check_in_time
                if (accommodation.check_out_time) accommodationData.check_out_time = accommodation.check_out_time
                
                await tripService.createAccommodation(trip.id, accommodationData)
              } else if (accommodation.id) {
                // Update existing accommodation - filter out empty date strings
                const updateData: any = {}
                if (accommodation.city !== undefined) updateData.city = accommodation.city
                if (accommodation.hotel_name !== undefined) updateData.hotel_name = accommodation.hotel_name
                if (accommodation.check_in_date) updateData.check_in_date = accommodation.check_in_date
                if (accommodation.check_out_date) updateData.check_out_date = accommodation.check_out_date
                if (accommodation.check_in_time !== undefined) updateData.check_in_time = accommodation.check_in_time || null
                if (accommodation.check_out_time !== undefined) updateData.check_out_time = accommodation.check_out_time || null
                
                await tripService.updateAccommodation(accommodation.id, updateData)
              }
            }
          }
        }
      } else if (editingSection === 'vlucht') {
        // Update flights
        for (const flight of editData.flights) {
          await tripService.updateFlight(flight.id, flight)
        }
      } else if (editingSection === 'verblijf') {
        // Update accommodations
        for (const accommodation of editData.accommodations) {
          // Check if this is a new accommodation (temporary ID starting with 'new-')
          if (accommodation.id && accommodation.id.startsWith('new-')) {
            // Create new accommodation
            await tripService.createAccommodation(trip.id, {
              city: accommodation.city,
              hotel_name: accommodation.hotel_name,
              check_in_date: accommodation.check_in_date,
              check_out_date: accommodation.check_out_date,
              check_in_time: accommodation.check_in_time || null,
              check_out_time: accommodation.check_out_time || null
            })
          } else {
            // Update existing accommodation
            await tripService.updateAccommodation(accommodation.id, accommodation)
          }
        }
        
        // Delete accommodations that were marked for deletion
        for (const accommodationId of deletedAccommodationIds) {
          await tripService.deleteAccommodation(accommodationId)
        }
      } else if (editingSection === 'transport') {
        // Update transport
        for (const transport of editData.transport) {
          await tripService.updateTransport(transport.id, transport)
        }
      }
      // Reload trip data after update
      // For archived trips, manually update state if reload fails
      try {
        // For archived trips, suppress error display during reload
        await loadTrip(editingSection === 'trip-basic' && trip.status === 'gearchiveerd')
      } catch (reloadError) {
        console.error('Error reloading trip after update:', reloadError)
        // For archived trips with basic info changes, manually update state
        if (editingSection === 'trip-basic' && trip.status === 'gearchiveerd') {
          const updatedTrip = { ...trip }
          if (editData.startdatum !== trip.startdatum) {
            updatedTrip.startdatum = editData.startdatum
          }
          if (editData.einddatum !== trip.einddatum) {
            updatedTrip.einddatum = editData.einddatum
          }
          setTrip(updatedTrip)
          // Error is already suppressed, so no need to clear it
        } else {
          // For other cases, show error
          setError('Reis is bijgewerkt, maar kon niet worden herladen. Ververs de pagina.')
        }
      }
      setEditingSection(null)
      setEditData({})
      setDeletedAccommodationIds([])
      setError(null) // Clear any previous errors
    } catch (error: any) {
      console.error('Error saving trip:', error)
      const errorMessage = error?.message || 'Er is een fout opgetreden bij het opslaan'
      setError(errorMessage)
    }
  }

  const handleCancelEdit = () => {
    setEditingSection(null)
    setEditData({})
    setDeletedAccommodationIds([])
    setShowDeleteAccommodationModal(false)
    setAccommodationsToDelete([])
  }

  const handleDeleteTrip = () => {
    if (!trip) return
    setShowDeleteModal(true)
  }

  const handleConfirmDelete = async () => {
    if (!trip) return

    try {
      await tripService.delete(trip.id)
      router.push('/dashboard/organisator/reizen')
    } catch (error) {
      console.error('Error deleting trip:', error)
      setError('Er is een fout opgetreden bij het verwijderen van de reis.')
    }
  }

  const handleCancelDelete = () => {
    setShowDeleteModal(false)
  }

  const handleRemovePilgrimClick = (pilgrimId: string, pilgrimName: string) => {
    if (trip?.status === 'gearchiveerd') {
      setError('Pelgrims kunnen niet worden verwijderd uit een gearchiveerde reis')
      return
    }
    setPilgrimToRemove({ id: pilgrimId, name: pilgrimName })
  }

  const handleConfirmRemovePilgrim = async () => {
    if (!trip || !pilgrimToRemove) return
    
    try {
      setRemovingPilgrim(pilgrimToRemove.id)
      await tripService.removePilgrimFromTrip(trip.id, pilgrimToRemove.id)
      // Reload trip to refresh pilgrim list
      await loadTrip()
      setPilgrimToRemove(null)
    } catch (error) {
      console.error('Error removing pilgrim from trip:', error)
      setError('Er is een fout opgetreden bij het verwijderen van de pelgrim uit de reis.')
    } finally {
      setRemovingPilgrim(null)
    }
  }

  const handleCancelRemovePilgrim = () => {
    setPilgrimToRemove(null)
  }

  const handleRefreshGroupsClick = () => {
    setShowRefreshGroupsModal(true)
  }

  const handleCreateGroup = async () => {
    if (!trip) return

    try {
      setCreatingGroup(true)
      setError(null)

      // Get existing groups to determine next group number
      const existingGroups = trip.groups || []
      const nextGroupNumber = existingGroups.length + 1
      const groupName = `Groep ${nextGroupNumber}`

      // Create new group
      await groupService.create({
        trip_id: trip.id,
        group_name: groupName,
        guide_id: null,
        max_pilgrims: trip.max_groepsgrootte || 15
      })

      // Reload trip data to show new group
      await loadTrip()
    } catch (error) {
      console.error('Error creating group:', error)
      setError('Er is een fout opgetreden bij het aanmaken van de groep')
    } finally {
      setCreatingGroup(false)
    }
  }

  // Pilgrim management functions
  const handleAddPilgrimClick = () => {
    if (trip?.status === 'gearchiveerd') {
      setError('Pelgrims kunnen niet worden toegevoegd aan een gearchiveerde reis')
      return
    }
    setShowAddPilgrimChoiceModal(true)
  }

  const handleManualAddChoice = async () => {
    setShowAddPilgrimChoiceModal(false)
    setShowManualAddModal(true)
    
    try {
      if (!trip || !user?.organisatie_id) {
        setError('Reis of organisatie informatie ontbreekt')
        return
      }

      // Get pilgrims available for this trip (not linked to any active trip)
      const availablePilgrims = await pilgrimService.getAvailableForTrip(trip.id, user.organisatie_id)
      setAvailablePilgrims(availablePilgrims)
    } catch (error) {
      console.error('Error loading available pilgrims:', error)
      setError('Er is een fout opgetreden bij het laden van beschikbare pelgrims')
    }
  }

  const handleImportChoice = () => {
    setShowAddPilgrimChoiceModal(false)
    setShowImportModal(true)
  }

  const handleAddPilgrimToTrip = async (pilgrimId: string) => {
    if (!trip) return

    try {
      setAddingPilgrim(pilgrimId)
      
      // Get access token
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No access token found')
      }

      // Add pilgrim to trip via API route (server-side for status update)
      const response = await fetch(`/api/trips/${trip.id}/pilgrims`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({ pilgrimId })
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to add pilgrim to trip')
      }
      
      // Reload trip data
      await loadTrip()
      
      // Update available pilgrims list
      setAvailablePilgrims(prev => prev.filter(p => p.id !== pilgrimId))
    } catch (error) {
      console.error('Error adding pilgrim to trip:', error)
      setError('Er is een fout opgetreden bij het toevoegen van de pelgrim aan de reis')
    } finally {
      setAddingPilgrim(null)
    }
  }

  const handleCloseManualAddModal = () => {
    setShowManualAddModal(false)
    setSearchQuery('')
    setAvailablePilgrims([])
  }

  const handleCloseChoiceModal = () => {
    setShowAddPilgrimChoiceModal(false)
  }

  const handleRoomManagementClick = (accommodationId: string) => {
    // Navigate to room management page for this accommodation
    router.push(`/dashboard/organisator/reizen/${tripId}/kamerindeling/${accommodationId}`)
  }

  const handleConfirmRefreshGroups = async () => {
    if (!trip) return

    try {
      setRefreshingGroups(true)
      setError(null)

      const response = await fetch(`/api/trips/${trip.id}/refresh-groups`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to refresh groups')
      }

      const result = await response.json()
      console.log('Groups refreshed:', result)

      // Reload trip data to show updated groups
      await loadTrip()
      setShowRefreshGroupsModal(false)
    } catch (error) {
      console.error('Error refreshing groups:', error)
      setError('Er is een fout opgetreden bij het vernieuwen van de groepen.')
    } finally {
      setRefreshingGroups(false)
    }
  }

  const handleCancelRefreshGroups = () => {
    setShowRefreshGroupsModal(false)
  }

  // Debounced trip settings update
  const debouncedUpdate = async (field: string, finalValue: number) => {
    if (!trip) return

    try {
      setSaving(true)
      setError(null)

      await tripService.updateSettings(trip.id, {
        [field]: finalValue
      })

      // Reload trip data
      await loadTrip()
    } catch (error) {
      console.error('Error updating trip setting:', error)
      setError('Er is een fout opgetreden bij het bijwerken van de instelling')
    } finally {
      setSaving(false)
    }
  }

  // Trip-specific settings handlers with debounce
  const handleTripSettingChange = (field: string, delta: number) => {
    if (!trip) return

    // Clear existing timeout
    if (updateTimeout) {
      clearTimeout(updateTimeout)
    }

    // Calculate new value
    const currentValue = trip[field as keyof typeof trip] as number || 15
    const newValue = Math.max(1, Math.min(365, currentValue + delta))

    // Update pending updates
    setPendingUpdates(prev => ({
      ...prev,
      [field]: newValue
    }))

    // Update trip state immediately for UI responsiveness
    setTrip(prev => prev ? {
      ...prev,
      [field]: newValue
    } : null)

    // Set new timeout for debounced update
    const timeout = setTimeout(() => {
      debouncedUpdate(field, newValue)
      setPendingUpdates(prev => {
        const updated = { ...prev }
        delete updated[field]
        return updated
      })
    }, 500) // 500ms delay

    setUpdateTimeout(timeout)
  }

  const handleTripToggleChange = async (field: string) => {
    if (!trip) return

    try {
      setSaving(true)
      setError(null)

      const currentValue = trip[field as keyof typeof trip] as boolean
      const newValue = !currentValue

      await tripService.updateSettings(trip.id, {
        [field]: newValue
      })

      // Reload trip data
      await loadTrip()
    } catch (error) {
      console.error('Error updating trip setting:', error)
      setError('Er is een fout opgetreden bij het bijwerken van de instelling')
    } finally {
      setSaving(false)
    }
  }


  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="reizen" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
            <div className="bg-white rounded-lg shadow p-8">
              <div className="h-64 bg-gray-200 rounded"></div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (error || !trip) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="reizen" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900">Reis niet gevonden</h1>
            <p className="text-gray-600 mt-2">De gevraagde reis kon niet worden gevonden.</p>
            <button
              onClick={() => router.push('/dashboard/organisator/reizen')}
              className="mt-4 px-4 py-2 bg-yellow-400 text-gray-800 rounded-lg hover:bg-yellow-500 transition-colors"
            >
              Terug naar reizen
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
        {/* Page Header */}
        <div className="mb-8">
          {/* Tab Navigation */}
          <div className="mt-6 border-b border-gray-200">
            <nav className="flex w-full">
              <button
                onClick={() => setActiveTab('reisinformatie')}
                className={`flex-1 py-2 px-4 text-lg font-medium ${
                  activeTab === 'reisinformatie'
                    ? 'border-b-2 border-yellow-400 text-gray-900'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Reisinformatie
              </button>
              <button
                onClick={() => setActiveTab('statistieken')}
                className={`flex-1 py-2 px-4 text-lg font-medium ${
                  activeTab === 'statistieken'
                    ? 'border-b-2 border-yellow-400 text-gray-900'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                Statistieken & Configuratie
              </button>
            </nav>
          </div>
        </div>

        {activeTab === 'reisinformatie' && (
          <div className="space-y-8">
            {/* Reisgegevens Section */}
            <div className="bg-white rounded-lg shadow p-6">
              {/* Trip Title with Edit Icon */}
              <div className="mb-6">
                {editingSection === 'trip-basic' ? (
                  <div className="flex items-center justify-between">
                    <input
                      type="text"
                      value={editData.reisnaam || ''}
                      onChange={(e) => setEditData({...editData, reisnaam: e.target.value})}
                      disabled={trip?.status === 'gearchiveerd'}
                      className={`text-2xl font-bold text-gray-800 border border-gray-300 rounded px-2 py-1 w-[460px] ${
                        trip?.status === 'gearchiveerd' 
                          ? 'bg-gray-100 text-gray-500 cursor-not-allowed' 
                          : 'bg-white'
                      }`}
                    />
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={handleDeleteTrip}
                        className="bg-red-500 text-white px-4 py-2 rounded hover:bg-red-600"
                      >
                        Verwijderen
                      </button>
                      <button
                        onClick={handleCancelEdit}
                        className="bg-white border border-yellow-400 text-yellow-400 px-4 py-2 rounded hover:bg-yellow-50"
                      >
                        Annuleren
                      </button>
                      <button
                        onClick={handleSaveEdit}
                        className={`px-4 py-2 rounded ${
                          trip?.status === 'gearchiveerd' && 
                          editData.startdatum === trip.startdatum && 
                          editData.einddatum === trip.einddatum
                            ? 'bg-gray-300 text-gray-500 cursor-not-allowed' 
                            : 'bg-yellow-400 text-white hover:bg-yellow-500'
                        }`}
                        disabled={
                          trip?.status === 'gearchiveerd' && 
                          editData.startdatum === trip.startdatum && 
                          editData.einddatum === trip.einddatum
                        }
                      >
                        Opslaan
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center">
                    <h3 className="text-2xl font-bold text-gray-800">{trip.reisnaam}</h3>
                    <button 
                      onClick={() => handleEditClick('trip-basic')}
                      className="ml-2"
                    >
                      <img src="/Edit_icon.png" alt="Edit" className="w-[25px] h-[30px]" />
                    </button>
                  </div>
                )}
              </div>
              
              {/* Trip Details Grid */}
              <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
                <div>
                  <p className="text-lg font-bold text-gray-900">Startdatum</p>
                  {editingSection === 'trip-basic' ? (
                    <input
                      type="date"
                      value={editData.startdatum || ''}
                      onChange={(e) => setEditData({...editData, startdatum: e.target.value})}
                      className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                    />
                  ) : (
                    <p className="text-lg text-gray-900">{formatDate(trip.startdatum)}</p>
                  )}
                </div>
                <div>
                  <p className="text-lg font-bold text-gray-900">Einddatum</p>
                  {editingSection === 'trip-basic' ? (
                    <input
                      type="date"
                      value={editData.einddatum || ''}
                      onChange={(e) => setEditData({...editData, einddatum: e.target.value})}
                      className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                    />
                  ) : (
                    <p className="text-lg text-gray-900">{formatDate(trip.einddatum)}</p>
                  )}
                </div>
                <div>
                  <p className="text-lg font-bold text-gray-900">Aantal steden</p>
                  {editingSection === 'trip-basic' ? (
                    <select
                      value={editData.aantal_steden || 2}
                      onChange={(e) => {
                        const newAantalSteden = parseInt(e.target.value)
                        const currentAantalSteden = editData.aantal_steden || trip?.aantal_steden || 2
                        const currentAccommodations = editData.accommodations || trip?.accommodations || []
                        const currentAccommodationsCount = currentAccommodations.length
                        
                        // If increasing aantal_steden
                        if (newAantalSteden > currentAccommodationsCount) {
                          // Automatically add new empty accommodation sections
                          const newAccommodations = [...currentAccommodations]
                          const accommodationsToAdd = newAantalSteden - currentAccommodationsCount
                          
                          for (let i = 0; i < accommodationsToAdd; i++) {
                            // Add new empty accommodation (will be created in database when saved)
                            newAccommodations.push({
                              id: `new-${Date.now()}-${i}`, // Temporary ID for new accommodations
                              city: '',
                              hotel_name: '',
                              check_in_date: '',
                              check_out_date: '',
                              check_in_time: '',
                              check_out_time: ''
                            })
                          }
                          
                          setEditData({
                            ...editData,
                            aantal_steden: newAantalSteden,
                            accommodations: newAccommodations
                          })
                        } 
                        // If decreasing aantal_steden
                        else if (newAantalSteden < currentAccommodationsCount) {
                          // Show modal to let user select which accommodations to delete
                          const excessCount = currentAccommodationsCount - newAantalSteden
                          setAccommodationsToDelete([]) // Start with no accommodations selected
                          setShowDeleteAccommodationModal(true)
                          
                          // Store the new aantal_steden temporarily (will be applied after modal confirmation)
                          setEditData({
                            ...editData,
                            aantal_steden: newAantalSteden,
                            _pendingAantalSteden: newAantalSteden,
                            _excessAccommodations: excessCount
                          })
                        } 
                        // If aantal_steden stays the same
                        else {
                          setEditData({...editData, aantal_steden: newAantalSteden})
                        }
                      }}
                      disabled={trip?.status === 'gearchiveerd'}
                      className={`text-lg text-gray-900 border border-gray-300 rounded px-2 py-1 w-full text-center h-9 ${
                        trip?.status === 'gearchiveerd' 
                          ? 'bg-gray-100 text-gray-500 cursor-not-allowed' 
                          : 'bg-white'
                      }`}
                    >
                      <option value={1}>1</option>
                      <option value={2}>2</option>
                      <option value={3}>3</option>
                      <option value={4}>4</option>
                      <option value={5}>5</option>
                    </select>
                  ) : (
                    <p className="text-lg text-gray-900 ml-14">{trip.aantal_steden || '2'}</p>
                  )}
                </div>
                <div>
                  <p className="text-lg font-bold text-gray-900">Status</p>
                  <span className={`inline-flex px-2 py-1 text-base font-semibold rounded-full ${getTripStatusColor(trip.status as 'gepland' | 'op_reis' | 'gearchiveerd')}`}>
                    {getTripStatusText(trip.status as 'gepland' | 'op_reis' | 'gearchiveerd')}
                  </span>
                </div>
              </div>
            </div>

            {/* Vlucht Section */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center">
                  <h2 className="text-lg font-semibold text-gray-800 border-b-2 border-yellow-400 pb-2">
                    Vlucht
                  </h2>
                  {editingSection !== 'vlucht' && trip?.status !== 'gearchiveerd' && (
                    <button 
                      onClick={() => handleEditClick('vlucht')}
                      className="ml-2"
                    >
                      <img src="/Edit_icon.png" alt="Edit" className="w-[25px] h-[30px]" />
                    </button>
                  )}
                </div>
                {editingSection === 'vlucht' && (
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="bg-white border border-yellow-400 text-yellow-400 px-4 py-2 rounded hover:bg-yellow-50"
                    >
                      Annuleren
                    </button>
                    <button
                      onClick={handleSaveEdit}
                      className="bg-yellow-400 text-white px-4 py-2 rounded hover:bg-yellow-500"
                    >
                      Opslaan
                    </button>
                  </div>
                )}
              </div>

              {trip.flights.length > 0 ? (
                <div className="space-y-6">
                  {trip.flights.map((flight, index) => (
                    <div key={flight.id} className="border border-gray-200 rounded-lg p-4">
                      <h3 className="text-lg font-medium text-gray-800 mb-4">
                        {index === 0 ? 'Heenvlucht' : 'Terugvlucht'}
                      </h3>
                      <div className="grid grid-cols-[minmax(200px,400px)_auto_1fr_auto_1fr] gap-y-6">
                        {/* Kolom 1: Vluchttype, Vertrektijd, Vertrek luchthaven */}
                        <div className="space-y-6 max-w-[400px]">
                          <div>
                            <p className="text-lg font-bold text-gray-900">Vluchttype</p>
                            {editingSection === 'vlucht' ? (
                              <select
                                value={editData.flights?.[index]?.connection_type || flight.connection_type}
                                onChange={(e) => {
                                  const newFlights = [...editData.flights]
                                  newFlights[index] = {...newFlights[index], connection_type: e.target.value}
                                  setEditData({...editData, flights: newFlights})
                                }}
                                className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                              >
                                <option value="direct">Direct</option>
                                <option value="met_overstap">Met overstap</option>
                              </select>
                            ) : (
                              <p className="text-lg text-gray-900">{flight.connection_type === 'direct' ? 'Direct' : 'Met overstap'}</p>
                            )}
                          </div>
                          <div>
                            <p className="text-lg font-bold text-gray-900">Vertrektijd</p>
                            {editingSection === 'vlucht' ? (
                              <input
                                type="time"
                                value={editData.flights?.[index]?.departure_time || flight.departure_time}
                                onChange={(e) => {
                                  const newFlights = [...editData.flights]
                                  newFlights[index] = {...newFlights[index], departure_time: e.target.value}
                                  setEditData({...editData, flights: newFlights})
                                }}
                                className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                              />
                            ) : (
                              <p className="text-lg text-gray-900">{formatTime(flight.departure_time)}</p>
                            )}
                          </div>
                          <div>
                            <p className="text-lg font-bold text-gray-900">Vertrek luchthaven</p>
                            {editingSection === 'vlucht' ? (
                              <select
                                value={editData.flights?.[index]?.departure_airport || flight.departure_airport}
                                onChange={(e) => {
                                  const newFlights = [...editData.flights]
                                  newFlights[index] = {...newFlights[index], departure_airport: e.target.value}
                                  setEditData({...editData, flights: newFlights})
                                }}
                                className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                              >
                                {airports.map((airport) => (
                                  <option key={airport.value} value={airport.value}>
                                    {airport.label}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <p className="text-lg text-gray-900">{flight.departure_airport}</p>
                            )}
                          </div>
                        </div>
                        
                        {/* Spacer tussen kolom 1 en 2 (2.25x de normale ruimte) */}
                        <div className="w-27"></div>
                        
                        {/* Kolom 2: Airline, Aankomsttijd, Aankomst luchthaven */}
                        <div className="space-y-6">
                          <div>
                            <p className="text-lg font-bold text-gray-900">Airline</p>
                            {editingSection === 'vlucht' ? (
                              <select
                                value={editData.flights?.[index]?.airline || flight.airline}
                                onChange={(e) => {
                                  const newFlights = [...editData.flights]
                                  newFlights[index] = {...newFlights[index], airline: e.target.value}
                                  setEditData({...editData, flights: newFlights})
                                }}
                                className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                              >
                                <option value="">Selecteer airline</option>
                                {airlines.map((airline) => (
                                  <option key={airline.value} value={airline.value}>
                                    {airline.label}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <p className="text-lg text-gray-900">{flight.airline}</p>
                            )}
                          </div>
                          <div>
                            <p className="text-lg font-bold text-gray-900">Aankomsttijd</p>
                            {editingSection === 'vlucht' ? (
                              <input
                                type="time"
                                value={editData.flights?.[index]?.arrival_time || flight.arrival_time}
                                onChange={(e) => {
                                  const newFlights = [...editData.flights]
                                  newFlights[index] = {...newFlights[index], arrival_time: e.target.value}
                                  setEditData({...editData, flights: newFlights})
                                }}
                                className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                              />
                            ) : (
                              <p className="text-lg text-gray-900">{formatTime(flight.arrival_time)}</p>
                            )}
                          </div>
                          <div>
                            <p className="text-lg font-bold text-gray-900">Aankomst luchthaven</p>
                            {editingSection === 'vlucht' ? (
                              <select
                                value={editData.flights?.[index]?.arrival_airport || flight.arrival_airport}
                                onChange={(e) => {
                                  const newFlights = [...editData.flights]
                                  newFlights[index] = {...newFlights[index], arrival_airport: e.target.value}
                                  setEditData({...editData, flights: newFlights})
                                }}
                                className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                              >
                                {airports.map((airport) => (
                                  <option key={airport.value} value={airport.value}>
                                    {airport.label}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <p className="text-lg text-gray-900">{flight.arrival_airport}</p>
                            )}
                          </div>
                        </div>
                        
                        {/* Spacer tussen kolom 2 en 3 (normale ruimte) */}
                        <div className="w-12"></div>
                        
                        {/* Kolom 3: Vluchtnummer */}
                        <div className="space-y-6">
                          <div>
                            <p className="text-lg font-bold text-gray-900">Vluchtnummer</p>
                            {editingSection === 'vlucht' ? (
                              <input
                                type="text"
                                value={editData.flights?.[index]?.flight_number ?? ''}
                                onChange={(e) => {
                                  const newFlights = [...(editData.flights || [])]
                                  if (!newFlights[index]) {
                                    newFlights[index] = {...flight}
                                  }
                                  newFlights[index] = {...newFlights[index], flight_number: e.target.value}
                                  setEditData({...editData, flights: newFlights})
                                }}
                                className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                              />
                            ) : (
                              <p className="text-lg text-gray-900">{flight.flight_number}</p>
                            )}
                          </div>
                          {/* Lege ruimte om alignment te behouden */}
                          <div></div>
                          <div></div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500">Geen vluchtinformatie beschikbaar</p>
              )}
            </div>

            {/* Verblijf Section */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center">
                  <h2 className="text-lg font-semibold text-gray-800 border-b-2 border-yellow-400 pb-2">
                    Verblijf
                  </h2>
                  {editingSection !== 'verblijf' && editingSection !== 'trip-basic' && trip?.status !== 'gearchiveerd' && (
                    <button 
                      onClick={() => handleEditClick('verblijf')}
                      className="ml-2"
                    >
                      <img src="/Edit_icon.png" alt="Edit" className="w-[25px] h-[30px]" />
                    </button>
                  )}
                </div>
                {(editingSection === 'verblijf' || editingSection === 'trip-basic') && (
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="bg-white border border-yellow-400 text-yellow-400 px-4 py-2 rounded hover:bg-yellow-50"
                    >
                      Annuleren
                    </button>
                    <button
                      onClick={handleSaveEdit}
                      className="bg-yellow-400 text-white px-4 py-2 rounded hover:bg-yellow-500"
                    >
                      Opslaan
                    </button>
                  </div>
                )}
              </div>

              {(() => {
                // Use editData.accommodations if in edit mode and available, otherwise use trip.accommodations
                const accommodationsToDisplay = (editingSection === 'trip-basic' || editingSection === 'verblijf') && editData.accommodations 
                  ? editData.accommodations.filter((acc: any) => !deletedAccommodationIds.includes(acc.id))
                  : trip?.accommodations || []
                
                // Show accommodations even if empty when in edit mode and aantal_steden > 0
                const shouldShowAccommodations = accommodationsToDisplay.length > 0 || 
                  ((editingSection === 'trip-basic' || editingSection === 'verblijf') && (editData.aantal_steden || trip?.aantal_steden || 0) > 0)
                
                return shouldShowAccommodations ? (
                  <div className="space-y-6">
                    {accommodationsToDisplay.map((accommodation: any, index: number) => (
                    <div key={accommodation.id} className="border border-gray-200 rounded-lg p-4">
                      <h3 className="text-lg font-medium text-gray-800 mb-4">Stad {index + 1}</h3>
                      <div className="grid grid-cols-[minmax(200px,400px)_auto_1fr] gap-y-6">
                        <div className="space-y-6 max-w-[400px]">
                          <div>
                            <p className="text-lg font-bold text-gray-900">Stad</p>
                          {(editingSection === 'verblijf' || editingSection === 'trip-basic') ? (
                            <select
                              value={editData.accommodations?.[index]?.city || accommodation.city}
                              onChange={(e) => {
                                const newAccommodations = [...editData.accommodations]
                                newAccommodations[index] = {...newAccommodations[index], city: e.target.value}
                                setEditData({...editData, accommodations: newAccommodations})
                              }}
                              className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                            >
                              {cities.map((city) => (
                                <option key={city.value} value={city.value}>
                                  {city.label}
                                </option>
                              ))}
                            </select>
                  ) : (
                    <p className="text-lg text-gray-900">{accommodation.city}</p>
                          )}
                          </div>
                          <div>
                            <p className="text-lg font-bold text-gray-900">Check-in</p>
                            {(editingSection === 'verblijf' || editingSection === 'trip-basic') ? (
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type="date"
                                  value={editData.accommodations?.[index]?.check_in_date || accommodation.check_in_date}
                                  onChange={(e) => {
                                    const newAccommodations = [...editData.accommodations]
                                    newAccommodations[index] = {...newAccommodations[index], check_in_date: e.target.value}
                                    setEditData({...editData, accommodations: newAccommodations})
                                  }}
                                  className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                                />
                                <input
                                  type="time"
                                  value={editData.accommodations?.[index]?.check_in_time || accommodation.check_in_time || ''}
                                  onChange={(e) => {
                                    const newAccommodations = [...editData.accommodations]
                                    newAccommodations[index] = {...newAccommodations[index], check_in_time: e.target.value}
                                    setEditData({...editData, accommodations: newAccommodations})
                                  }}
                                  className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                                />
                              </div>
                            ) : (
                              <p className="text-lg text-gray-900">
                                {formatDate(accommodation.check_in_date)}
                                {accommodation.check_in_time && ` ${accommodation.check_in_time.substring(0, 5)}`}
                              </p>
                            )}
                          </div>
                        </div>
                        
                        {/* Spacer tussen kolom 1 en 2 (zelfde als Vlucht sectie) */}
                        <div className="w-27"></div>
                        
                        {/* Kolom 2: Hotel, Check-out */}
                        <div className="space-y-6">
                          <div>
                            <p className="text-lg font-bold text-gray-900">Hotel</p>
                            {(editingSection === 'verblijf' || editingSection === 'trip-basic') ? (
                              <select
                                value={editData.accommodations?.[index]?.hotel_name || accommodation.hotel_name}
                                onChange={(e) => {
                                  const newAccommodations = [...editData.accommodations]
                                  newAccommodations[index] = {...newAccommodations[index], hotel_name: e.target.value}
                                  setEditData({...editData, accommodations: newAccommodations})
                                }}
                                className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                              >
                                <option value="">Selecteer hotel</option>
                                {getHotelsForCity(editData.accommodations?.[index]?.city || accommodation.city).map((hotel: any) => (
                                  <option key={hotel.value} value={hotel.value}>
                                    {hotel.label}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <p className="text-lg text-gray-900">{accommodation.hotel_name}</p>
                            )}
                          </div>
                          <div>
                            <p className="text-lg font-bold text-gray-900">Check-out</p>
                            {(editingSection === 'verblijf' || editingSection === 'trip-basic') ? (
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  type="date"
                                  value={editData.accommodations?.[index]?.check_out_date || accommodation.check_out_date}
                                  onChange={(e) => {
                                    const newAccommodations = [...editData.accommodations]
                                    newAccommodations[index] = {...newAccommodations[index], check_out_date: e.target.value}
                                    setEditData({...editData, accommodations: newAccommodations})
                                  }}
                                  className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                                />
                                <input
                                  type="time"
                                  value={editData.accommodations?.[index]?.check_out_time || accommodation.check_out_time || ''}
                                  onChange={(e) => {
                                    const newAccommodations = [...editData.accommodations]
                                    newAccommodations[index] = {...newAccommodations[index], check_out_time: e.target.value}
                                    setEditData({...editData, accommodations: newAccommodations})
                                  }}
                                  className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                                />
                              </div>
                            ) : (
                              <p className="text-lg text-gray-900">
                                {formatDate(accommodation.check_out_date)}
                                {accommodation.check_out_time && ` ${accommodation.check_out_time.substring(0, 5)}`}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500">Geen verblijfinformatie beschikbaar</p>
                )
              })()}
            </div>

            {/* Transport Section */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center">
                  <h2 className="text-lg font-semibold text-gray-800 border-b-2 border-yellow-400 pb-2">
                    Transport
                  </h2>
                  {editingSection !== 'transport' && trip?.status !== 'gearchiveerd' && (
                    <button 
                      onClick={() => handleEditClick('transport')}
                      className="ml-2"
                    >
                      <img src="/Edit_icon.png" alt="Edit" className="w-[25px] h-[30px]" />
                    </button>
                  )}
                </div>
                {editingSection === 'transport' && (
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="bg-white border border-yellow-400 text-yellow-400 px-4 py-2 rounded hover:bg-yellow-50"
                    >
                      Annuleren
                    </button>
                    <button
                      onClick={handleSaveEdit}
                      className="bg-yellow-400 text-white px-4 py-2 rounded hover:bg-yellow-500"
                    >
                      Opslaan
                    </button>
                  </div>
                )}
              </div>

              {trip.transport.length > 0 ? (
                <div className="space-y-4">
                  {trip.transport.map((transport, index) => (
                    <div key={transport.id} className="border border-gray-200 rounded-lg p-4">
                      <div className="grid grid-cols-[minmax(200px,400px)_auto_1fr_auto_1fr] gap-y-6">
                        {/* Kolom 1: Route */}
                        <div className="space-y-6 max-w-[400px]">
                          <div>
                            <p className="text-lg font-bold text-gray-900">Route</p>
                            {editingSection === 'transport' ? (
                              <input
                                type="text"
                                value={editData.transport?.[index]?.route_name || transport.route_name}
                                onChange={(e) => {
                                  const newTransport = [...editData.transport]
                                  newTransport[index] = {...newTransport[index], route_name: e.target.value}
                                  setEditData({...editData, transport: newTransport})
                                }}
                                className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                              />
                            ) : (
                              <p className="text-lg text-gray-900">{transport.route_name}</p>
                            )}
                          </div>
                        </div>
                        
                        {/* Spacer tussen kolom 1 en 2 (zelfde als Vlucht en Verblijf secties) */}
                        <div className="w-27"></div>
                        
                        {/* Kolom 2: Transporttype */}
                        <div className="space-y-6">
                          <div>
                            <p className="text-lg font-bold text-gray-900">Transporttype</p>
                            {editingSection === 'transport' ? (
                              <select
                                value={editData.transport?.[index]?.transport_type || transport.transport_type || ''}
                                onChange={(e) => {
                                  const newTransport = [...editData.transport]
                                  newTransport[index] = {...newTransport[index], transport_type: e.target.value}
                                  setEditData({...editData, transport: newTransport})
                                }}
                                className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 w-full h-9"
                              >
                                <option value="">Selecteer transporttype</option>
                                <option value="Bus">Bus</option>
                                <option value="Trein">Trein</option>
                                <option value="Taxi">Taxi</option>
                                <option value="Privé auto">Privé auto</option>
                              </select>
                            ) : (
                              <p className="text-lg text-gray-900">{transport.transport_type}</p>
                            )}
                          </div>
                        </div>
                        
                        {/* Spacer tussen kolom 2 en 3 (normale ruimte) */}
                        <div className="w-12"></div>
                        
                        {/* Kolom 3: Datum & Tijd */}
                        <div className="space-y-6">
                          <div>
                            <p className="text-lg font-bold text-gray-900">Datum & Tijd</p>
                            {editingSection === 'transport' ? (
                              <div className="flex space-x-2">
                                <input
                                  type="date"
                                  value={editData.transport?.[index]?.transport_date || transport.transport_date}
                                  onChange={(e) => {
                                    const newTransport = [...editData.transport]
                                    newTransport[index] = {...newTransport[index], transport_date: e.target.value}
                                    setEditData({...editData, transport: newTransport})
                                  }}
                                  className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 flex-1 h-9"
                                />
                                <input
                                  type="time"
                                  value={editData.transport?.[index]?.transport_time || transport.transport_time}
                                  onChange={(e) => {
                                    const newTransport = [...editData.transport]
                                    newTransport[index] = {...newTransport[index], transport_time: e.target.value}
                                    setEditData({...editData, transport: newTransport})
                                  }}
                                  className="text-lg text-gray-900 bg-white border border-gray-300 rounded px-2 py-1 flex-1 h-9"
                                />
                              </div>
                            ) : (
                              <p className="text-lg text-gray-900">
                                {formatDate(transport.transport_date)} - {formatTime(transport.transport_time)}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500">Geen transportinformatie beschikbaar</p>
              )}
            </div>

            {/* Pelgrims Section */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center">
                  <h2 className="text-lg font-semibold text-gray-800">
                    Pelgrims {(() => {
                      const filteredPilgrims = getFilteredPilgrims()
                      const totalPilgrims = trip?.pilgrims?.length || 0
                      if (searchQuery && filteredPilgrims.length !== totalPilgrims) {
                        return `(${filteredPilgrims.length} van ${totalPilgrims})`
                      }
                      return totalPilgrims > 0 ? `(${totalPilgrims})` : ''
                    })()}
                  </h2>
                </div>
                <div className="flex items-center space-x-4">
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Zoeken"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                    />
                    <svg className="absolute left-3 top-2.5 h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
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
              
              {trip?.pilgrims && trip.pilgrims.length > 0 ? (
                getFilteredPilgrims().length > 0 ? (
                <div className="overflow-x-auto">
                  {/* Header */}
                  <div className="grid grid-cols-6 gap-4 py-4 border-b border-gray-200 text-lg text-gray-700 font-medium">
                    <div className="flex justify-center items-center"></div>
                    <div 
                      className="flex justify-center items-center cursor-pointer hover:text-gray-900 transition-colors select-none"
                      onClick={() => handleSort('voornaam')}
                    >
                      <span className="mr-1">Voornaam</span>
                      {getSortIcon('voornaam')}
                    </div>
                    <div 
                      className="flex justify-center items-center cursor-pointer hover:text-gray-900 transition-colors select-none"
                      onClick={() => handleSort('achternaam')}
                    >
                      <span className="mr-1">Achternaam</span>
                      {getSortIcon('achternaam')}
                    </div>
                    <div 
                      className="flex justify-center items-center cursor-pointer hover:text-gray-900 transition-colors select-none"
                      onClick={() => handleSort('group_name')}
                    >
                      <span className="mr-1">Groep</span>
                      {getSortIcon('group_name')}
                    </div>
                    <div className="flex justify-center items-center"></div>
                    <div className="flex justify-center items-center"></div>
                  </div>
                  
                  {/* Rows */}
                  {getCurrentPagePilgrims().map((pilgrim) => (
                    <div key={pilgrim.id} className="grid grid-cols-6 gap-4 py-4 border-b border-gray-100 items-center">
                      <div className="flex justify-center items-center">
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
                      <div className="flex justify-center items-center text-lg text-gray-900">{pilgrim.voornaam}</div>
                      <div className="flex justify-center items-center text-lg text-gray-900">{pilgrim.achternaam}</div>
                      <div className="flex justify-center items-center text-lg text-gray-600">
                        {pilgrim.group_name ? (
                          <span className="text-gray-800">{pilgrim.group_name}</span>
                        ) : (
                          '-'
                        )}
                      </div>
                      <div className="flex justify-center items-center">
                        {trip?.status !== 'gearchiveerd' && (
                          <button
                            onClick={() => handleRemovePilgrimClick(pilgrim.id, `${pilgrim.voornaam} ${pilgrim.achternaam}`)}
                            disabled={removingPilgrim === pilgrim.id}
                            className="px-4 py-1.5 text-lg border border-red-500 text-red-500 rounded-lg hover:bg-red-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {removingPilgrim === pilgrim.id ? 'Verwijderen...' : 'Verwijder'}
                          </button>
                        )}
                      </div>
                      <div className="flex justify-center items-center">
                        <button
                          onClick={() => window.location.href = `/dashboard/organisator/pelgrims/${pilgrim.id}`}
                          className="text-yellow-400 hover:text-yellow-500"
                        >
                          <img 
                            src="/Arrow_icon.png" 
                            alt="Navigate" 
                            className="w-[40px] h-[40px]"
                          />
                        </button>
                      </div>
                    </div>
                  ))}
                  
                  {/* Pagination */}
                  {getTotalPages() > 1 && (
                    <div className="flex items-center justify-center mt-6 space-x-2">
                      {/* Previous button */}
                      <button
                        onClick={handlePreviousPage}
                        disabled={currentPage === 1}
                        className="px-3 py-2 text-lg font-medium text-gray-500 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Vorige
                      </button>
                      
                      {/* Page numbers */}
                      {Array.from({ length: getTotalPages() }, (_, i) => i + 1).map((page) => (
                        <button
                          key={page}
                          onClick={() => handlePageChange(page)}
                          className={`px-3 py-2 text-lg font-medium rounded-md ${
                            currentPage === page
                              ? 'bg-yellow-400 text-gray-800'
                              : 'text-gray-500 bg-white border border-gray-300 hover:bg-gray-50'
                          }`}
                        >
                          {page}
                        </button>
                      ))}
                      
                      {/* Next button */}
                      <button
                        onClick={handleNextPage}
                        disabled={currentPage === getTotalPages()}
                        className="px-3 py-2 text-lg font-medium text-gray-500 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Volgende
                      </button>
                    </div>
                  )}
                </div>
                ) : (
                  <p className="text-gray-500 text-center py-8">
                    Geen pelgrims gevonden die overeenkomen met je zoekopdracht.
                  </p>
                )
              ) : (
                <p className="text-gray-500">
                  Er zijn nog geen pelgrims gekoppeld aan deze reis. Importeer pelgrims, zodat deze automatisch aan een groep worden toegevoegd.
                </p>
              )}
            </div>

            {/* Groepen Section */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center">
                  <h2 className="text-lg font-semibold text-gray-800">Groepen</h2>
                </div>
                {trip?.status !== 'gearchiveerd' && (
                  <div className="flex items-center space-x-4">
                    <button 
                      onClick={handleCreateGroup}
                      disabled={creatingGroup}
                      className="bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {creatingGroup ? 'Aanmaken...' : 'Toevoegen'}
                    </button>
                    <button 
                      onClick={handleRefreshGroupsClick}
                      disabled={refreshingGroups}
                      className="p-2 text-gray-400 hover:text-gray-600 disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Groepen opnieuw indelen"
                    >
                      <svg className="w-[25px] h-[25px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                    </button>
                  </div>
                )}
              </div>
              
              {trip?.groups && trip.groups.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {trip.groups.map((group) => (
                    <div key={group.id} className="border border-gray-200 rounded-lg p-6 flex flex-col justify-between">
                      <div>
                        <h3 className="text-lg font-semibold text-gray-800 mb-2">{group.group_name}</h3>
                        <div className="text-lg text-gray-600 mb-4 space-y-1">
                          <p>{group.guide ? `${group.guide.voornaam} ${group.guide.achternaam}` : 'Geen begeleider toegewezen'}</p>
                          <p>{group.pilgrim_count || 0} pelgrims</p>
                        </div>
                      </div>
                      <div className="flex justify-center">
                        <button 
                          onClick={() => router.push(`/dashboard/organisator/reizen/${trip.id}/groepen/${group.id}`)}
                          className="w-3/5 bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors"
                        >
                          Bekijken
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500">
                  Er zijn nog geen groepen aangemaakt. Groepen worden automatisch aangemaakt wanneer pelgrims worden geïmporteerd.
                </p>
              )}
            </div>

            {/* Kamerindeling Section */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="mb-6">
                <h2 className="text-lg font-semibold text-gray-800">Kamerindeling</h2>
              </div>
              
              <div className="grid grid-cols-2 gap-6">
                {trip.accommodations.map((accommodation, index) => (
                  <div key={accommodation.id} className="border border-gray-200 rounded-lg p-4">
                    <h3 className="text-lg font-medium text-gray-800 mb-4">{accommodation.city}</h3>
                    <div className="grid grid-cols-1 gap-4">
                      <div>
                        <p className="text-lg font-bold text-gray-900">Hotel</p>
                        <p className="text-lg text-gray-900">{accommodation.hotel_name}</p>
                      </div>
                      <div>
                        <p className="text-lg font-bold text-gray-900">Kamerbeschikbaarheid</p>
                        <p className="text-lg text-gray-900">
                          {accommodationData[accommodation.id]?.roomTypeCounts?.length > 0 
                            ? "Ingevoerd" 
                            : "Niet ingevoerd"}
                        </p>
                      </div>
                      <div>
                        <p className="text-lg font-bold text-gray-900">Kamerindeling</p>
                        <p className="text-lg text-gray-900">
                          {(() => {
                            const roomTypeCounts = accommodationData[accommodation.id]?.roomTypeCounts?.length || 0
                            const roomAssignments = accommodationData[accommodation.id]?.roomAssignments?.length || 0
                            
                            // Kamerindeling is alleen ingevoerd als er kamers zijn EN er assignments zijn
                            if (roomTypeCounts > 0 && roomAssignments > 0) {
                              return "Ingevoerd"
                            } else if (roomTypeCounts > 0) {
                              return "Niet ingevoerd"
                            } else {
                              return "Niet ingevoerd"
                            }
                          })()}
                        </p>
                      </div>
                      <div className="flex justify-center mt-4">
                        <button 
                          onClick={() => handleRoomManagementClick(accommodation.id)}
                          className="w-3/5 bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors"
                        >
                          Bekijken
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Reisschema Section */}
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center">
                  <h2 className="text-lg font-semibold text-gray-800">Reisschema</h2>
                </div>
                <div className="flex items-center space-x-3">
                  {scheduleData && scheduleData.length > 0 && trip?.status !== 'gearchiveerd' && (
                    <button 
                      onClick={handleRefreshSchedule}
                      disabled={loadingSchedule}
                      className="p-2 text-gray-400 hover:text-gray-600 disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Reisschema bijwerken met laatste trip gegevens"
                    >
                      {loadingSchedule ? (
                        <div className="animate-spin rounded-full h-[25px] w-[25px] border-b-2 border-gray-400"></div>
                      ) : (
                        <svg className="w-[25px] h-[25px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                        </svg>
                      )}
                    </button>
                  )}
                  {(!scheduleData || scheduleData.length === 0) && trip?.status !== 'gearchiveerd' && (
                    <button 
                      onClick={handleCreateSchedule}
                      disabled={loadingSchedule}
                      className="bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                    >
                      {loadingSchedule ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-800 mr-2"></div>
                          Schema aanmaken...
                        </>
                      ) : (
                        'Schema aanmaken'
                      )}
                    </button>
                  )}
                </div>
              </div>
              {scheduleData && scheduleData.length > 0 ? (
                <TripSchedule 
                  key={scheduleRefreshKey}
                  tripId={tripId} 
                  startDate={trip?.startdatum || ''} 
                  endDate={trip?.einddatum || ''}
                  tripStatus={trip?.status}
                />
              ) : (
                <p className="text-gray-500">Geen reisschema beschikbaar</p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'statistieken' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left Column */}
            <div className="space-y-6">
              {/* Boekingen & Omzet */}
              <div className="bg-white rounded-lg shadow p-6 h-[450px] flex flex-col">
                <h2 className="text-lg font-semibold text-gray-800 mb-6">Boekingen & Omzet</h2>
                
                {/* Key Metrics */}
                <div className="grid grid-cols-3 gap-4 mb-6">
                  <div className="text-center">
                    <div className="text-3xl font-bold text-yellow-400">19</div>
                    <div className="text-lg text-gray-600">Aantal boekingen</div>
                  </div>
                  <div className="text-center">
                    <div className="text-3xl font-bold text-yellow-400">39</div>
                    <div className="text-lg text-gray-600">Aantal pelgrims</div>
                  </div>
                  <div className="text-center">
                    <div className="text-3xl font-bold text-yellow-400">€92.000</div>
                    <div className="text-lg text-gray-600">Totale omzet</div>
                  </div>
                </div>

                {/* Recent Bookings */}
                <div className="flex-1 overflow-y-auto">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between py-2 border-b border-gray-100">
                      <div className="flex-1">
                        <div className="font-medium text-gray-900">#TT5663</div>
                      </div>
                      <div className="flex-1 text-center">
                        <div className="text-lg text-gray-600">01-07-2025</div>
                      </div>
                      <div className="flex-1 text-right">
                        <div className="font-medium text-gray-900">€8.380</div>
                      </div>
                      <div className="ml-4">
                        <img 
                          src="/Arrow_icon.png" 
                          alt="Navigate" 
                          className="w-[40px] h-[40px]"
                        />
                      </div>
                    </div>
                    
                    {[
                      { id: '#TT5664', date: '02-07-2025', amount: '€7.920' },
                      { id: '#TT5665', date: '03-07-2025', amount: '€9.150' }
                    ].map((booking, index) => (
                      <div key={index} className="flex items-center justify-between py-2 border-b border-gray-100">
                        <div className="flex-1">
                          <div className="font-medium text-gray-900">{booking.id}</div>
                        </div>
                        <div className="flex-1 text-center">
                          <div className="text-lg text-gray-600">{booking.date}</div>
                        </div>
                        <div className="flex-1 text-right">
                          <div className="font-medium text-gray-900">{booking.amount}</div>
                        </div>
                        <div className="ml-4">
                          <img 
                            src="/Arrow_icon.png" 
                            alt="Navigate" 
                            className="w-[40px] h-[40px]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-4">
                  <button className="text-yellow-400 hover:text-yellow-500 text-lg font-medium">
                    Bekijk alle boekingen
                  </button>
                </div>
              </div>

              {/* Medische en bijzondere behoeften */}
              <div className="bg-white rounded-lg shadow p-6 h-[450px] flex flex-col">
                <h2 className="text-lg font-semibold text-gray-800 mb-6">Medische en bijzondere behoeften</h2>
                
                <div className="flex-1 flex items-center justify-center">
                  {loadingMedicalNeeds ? (
                    <div className="flex items-center justify-center">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-yellow-400"></div>
                      <span className="ml-2 text-gray-600">Laden...</span>
                    </div>
                  ) : medicalNeedsData ? (
                    <div className="grid grid-cols-2 gap-8 w-full">
                      {/* Medische aandoeningen */}
                      <div className="flex flex-col items-center">
                        <div className="text-2xl font-bold text-yellow-400 mb-2">
                          {medicalNeedsData.medicalConditions.length}
                        </div>
                        <div className="text-lg text-gray-600 mb-4">Medische aandoeningen</div>
                        
                        {medicalNeedsData.medicalConditions.length > 0 ? (
                          <div className="w-full">
                            <PieChart
                              data={[
                                ...medicalNeedsData.medicalConditions.map((condition: any, index: number) => {
                                  // Zachte, warme kleuren die passen bij de gele huisstijl
                                  const colors = [
                                    '#f59e0b', // Amber-500
                                    '#d97706', // Amber-600  
                                    '#b45309', // Amber-700
                                    '#92400e', // Amber-800
                                    '#fbbf24', // Amber-400
                                    '#f59e0b', // Amber-500 (fallback)
                                  ]
                                  return {
                                    label: condition.condition,
                                    value: condition.count,
                                    color: colors[index % colors.length]
                                  }
                                }),
                                {
                                  label: 'Geen medische aandoeningen',
                                  value: medicalNeedsData.totalPilgrims - medicalNeedsData.medicalConditions.reduce((sum: number, condition: any) => sum + condition.count, 0),
                                  color: '#e5e7eb' // Gray-200 - grijs zoals "Geen rolstoel"
                                }
                              ]}
                              size={150}
                              showLegend={true}
                              hideFromLegend={['Geen medische aandoeningen']}
                            />
                          </div>
                        ) : (
                          <div className="text-gray-400 text-lg">Geen medische aandoeningen</div>
                        )}
                      </div>

                      {/* Mobiliteitsbehoeften */}
                      <div className="border-l border-gray-200 pl-8 flex flex-col items-center">
                        <div className="text-2xl font-bold text-yellow-400 mb-2">
                          {medicalNeedsData.mobilityNeeds.rolstoel}
                        </div>
                        <div className="text-lg text-gray-600 mb-4">Rolstoelgebruikers</div>
                        
                        {medicalNeedsData.mobilityNeeds.rolstoel > 0 ? (
                          <div className="w-full">
                            <PieChart
                              data={[
                                {
                                  label: 'Rolstoel',
                                  value: medicalNeedsData.mobilityNeeds.rolstoel,
                                  color: '#f59e0b'
                                },
                                {
                                  label: 'Geen rolstoel',
                                  value: medicalNeedsData.totalPilgrims - medicalNeedsData.mobilityNeeds.rolstoel,
                                  color: '#e5e7eb'
                                }
                              ]}
                              size={150}
                              showLegend={true}
                              hideFromLegend={['Geen rolstoel']}
                            />
                          </div>
                        ) : (
                          <div className="text-gray-400 text-lg">Geen rolstoelgebruikers</div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="text-gray-400 text-lg">Geen medische gegevens beschikbaar</div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column */}
            <div className="space-y-6">
              {/* Kamerbezetting */}
              <div className="bg-white rounded-lg shadow p-6 h-[450px] flex flex-col">
                <h2 className="text-lg font-semibold text-gray-800 mb-6">Kamerbezetting</h2>
                
                <div className="flex-1 flex flex-col px-8">
                  {/* Accommodation Selector */}
                  {roomOccupancyData && roomOccupancyData.accommodations.length > 1 && (
                    <div className="mb-4">
                      <div className="flex space-x-2">
                        {roomOccupancyData.accommodations.map((accommodation: any, index: number) => (
                          <button
                            key={accommodation.id}
                            onClick={() => setSelectedAccommodationId(accommodation.id)}
                            className={`px-3 py-1 text-lg transition-colors border-b-2 ${
                              selectedAccommodationId === accommodation.id
                                ? 'border-yellow-400 font-bold text-gray-800'
                                : 'border-transparent text-gray-600 hover:text-gray-800'
                            }`}
                          >
                            {accommodation.city} - {accommodation.hotel_name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {loadingRoomOccupancy ? (
                    <div className="flex-1 flex items-center justify-center">
                      <div className="text-gray-500">Laden...</div>
                    </div>
                  ) : roomOccupancyData && selectedAccommodationId ? (
                    (() => {
                      const selectedAccommodation = roomOccupancyData.accommodations.find(
                        (acc: any) => acc.id === selectedAccommodationId
                      )

                      if (!selectedAccommodation) {
                        return (
                          <div className="flex-1 flex items-center justify-center">
                            <div className="text-gray-500">Geen accommodatie geselecteerd</div>
                          </div>
                        )
                      }

                      return (
                        <>
                          {/* Header with occupancy */}
                          <div className="mb-6 text-center">
                            <div className="text-4xl font-bold text-yellow-400">
                              {selectedAccommodation.total_occupied}/{selectedAccommodation.total_rooms}
                            </div>
                            <div className="text-lg text-gray-600">Bezette kamers</div>
                          </div>

                          {/* Room Types */}
                          <div className="space-y-4">
                            {(() => {
                              // Calculate maximum rooms across all room types for consistent sizing
                              const maxRooms = Math.max(...selectedAccommodation.room_types.map((roomType: any) => roomType.rooms.length))
                              const gap = 4 // px
                              const defaultSize = 16 // standaard blokgrootte (zoals in legenda)
                              
                              // Bereken hoe breed de blokjes maximaal kunnen zijn
                              const maxPossibleWidth = `calc((100% - (${maxRooms - 1} * ${gap}px)) / ${maxRooms})`
                              
                              // Gebruik CSS min() om nooit groter te worden dan de standaardmaat
                              const blockWidth = `min(${defaultSize}px, ${maxPossibleWidth})`
                              
                              return selectedAccommodation.room_types.map((roomType: any) => (
                                <div key={roomType.room_type} className="w-full">
                                  <div className="flex items-center gap-2">
                                    <span className="w-24 text-lg font-medium text-gray-700">
                                      {roomType.room_type}
                                    </span>
                                    <div className="flex flex-1 items-center gap-[4px]">
                                      {roomType.rooms
                                        .sort((a: any, b: any) => {
                                          // Sort by occupancy status: occupied first, then free
                                          // Within same status, sort by room number
                                          if (a.is_fully_occupied !== b.is_fully_occupied) {
                                            return a.is_fully_occupied ? -1 : 1
                                          }
                                          return a.room_number.localeCompare(b.room_number)
                                        })
                                        .map((room: any, roomIndex: number) => (
                                          <div
                                            key={room.id}
                                            className={`h-4 rounded ${
                                              room.is_fully_occupied ? 'bg-yellow-400' : 'bg-gray-300'
                                            }`}
                                            style={{
                                              width: blockWidth,
                                              height: '16px'
                                            }}
                                            title={`Kamer ${room.room_number}: ${room.current_occupancy}/${room.max_occupancy} bezet`}
                                          ></div>
                                        ))}
                                    </div>
                                  </div>
                                </div>
                              ))
                            })()}
                          </div>

                          {/* Legend */}
                          <div className="flex space-x-4 mt-6">
                            <div className="flex items-center">
                              <div className="w-4 h-4 bg-gray-300 rounded mr-2"></div>
                              <span className="text-xs text-gray-600">- Vrij</span>
                            </div>
                            <div className="flex items-center">
                              <div className="w-4 h-4 bg-yellow-400 rounded mr-2"></div>
                              <span className="text-xs text-gray-600">- Bezet</span>
                            </div>
                          </div>
                        </>
                      )
                    })()
                  ) : (
                    <div className="flex-1 flex items-center justify-center">
                      <div className="text-gray-500">Geen kamergegevens beschikbaar</div>
                    </div>
                  )}
                </div>
              </div>

              {/* Configuratie */}
              <div className="bg-white rounded-lg shadow p-6 h-[450px] flex flex-col">
                <h2 className="text-lg font-semibold text-gray-800 mb-6">Configuratie</h2>
                
                <div className="flex-1 overflow-y-auto">
                  <div className="space-y-4">
                    {/* Reis-ID */}
                    <div className="flex items-center justify-between pb-4" style={{ borderBottom: '1px solid #c2c2c2' }}>
                      <label className="text-lg font-medium text-gray-700">Reis-ID</label>
                      <span className="text-lg text-gray-900 font-mono">{trip.reiscode}</span>
                    </div>

                  {/* Maximale groepsgrootte */}
                  <div className="flex items-center justify-between pb-4" style={{ borderBottom: '1px solid #c2c2c2' }}>
                    <label className="text-lg font-medium text-gray-700">Maximale groepsgrootte</label>
                    <div className="flex items-center space-x-3">
                      <button
                        onClick={() => handleTripSettingChange('max_groepsgrootte', -1)}
                        className="w-8 h-8 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center hover:bg-gray-300 transition-colors"
                        disabled={saving}
                        style={{ pointerEvents: 'auto' }}
                      >
                        <svg className="w-[40px] h-[40px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                        </svg>
                      </button>
                      <span className="text-lg font-semibold text-gray-800 min-w-[2rem] text-center">
                        {trip.max_groepsgrootte || 15}
                      </span>
                      <button
                        onClick={() => handleTripSettingChange('max_groepsgrootte', 1)}
                        className="w-8 h-8 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center hover:bg-gray-300 transition-colors"
                        disabled={saving}
                        style={{ pointerEvents: 'auto' }}
                      >
                        <svg className="w-[40px] h-[40px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  {/* Reis publiceren op site */}
                  <div className="flex items-center justify-between pb-4" style={{ borderBottom: '1px solid #c2c2c2' }}>
                    <label className="text-lg font-medium text-gray-700">Reis publiceren op site</label>
                    <button
                      onClick={() => handleTripToggleChange('reis_publiceren_op_site')}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        trip.reis_publiceren_op_site !== false ? 'bg-yellow-400' : 'bg-gray-200'
                      }`}
                      disabled={saving}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          trip.reis_publiceren_op_site !== false ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Pushbericht bij wijziging in reisschema */}
                  <div className="flex items-center justify-between pb-4" style={{ borderBottom: '1px solid #c2c2c2' }}>
                    <label className="text-lg font-medium text-gray-700">Pushbericht bij wijziging in reisschema</label>
                    <button
                      onClick={() => handleTripToggleChange('pushbericht_reisschema_wijziging')}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        trip.pushbericht_reisschema_wijziging !== false ? 'bg-yellow-400' : 'bg-gray-200'
                      }`}
                      disabled={saving}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          trip.pushbericht_reisschema_wijziging !== false ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Toon reisschema vanaf */}
                  <div className="flex items-center justify-between pb-4" style={{ borderBottom: '1px solid #c2c2c2' }}>
                    <label className="text-lg font-medium text-gray-700">Toon reisschema vanaf (dagen voor vertrek)</label>
                    <div className="flex items-center space-x-3">
                      <button
                        onClick={() => handleTripSettingChange('toon_reisschema_dagen_voor_vertrek', -1)}
                        className="w-8 h-8 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center hover:bg-gray-300 transition-colors"
                        disabled={saving}
                      >
                        <svg className="w-[40px] h-[40px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                        </svg>
                      </button>
                      <span className="text-lg font-semibold text-gray-800 min-w-[2rem] text-center">
                        {trip.toon_reisschema_dagen_voor_vertrek || 7}
                      </span>
                      <button
                        onClick={() => handleTripSettingChange('toon_reisschema_dagen_voor_vertrek', 1)}
                        className="w-8 h-8 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center hover:bg-gray-300 transition-colors"
                        disabled={saving}
                      >
                        <svg className="w-[40px] h-[40px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                        </svg>
                      </button>
                    </div>
                  </div>

                    {/* Stuur survey aantal dagen na reis */}
                    <div className="flex items-center justify-between pb-4" style={{ borderBottom: '1px solid #c2c2c2' }}>
                      <label className="text-lg font-medium text-gray-700">Stuur survey aantal dagen na reis</label>
                      <div className="flex items-center space-x-3">
                        <button
                          onClick={() => handleTripSettingChange('stuur_survey_dagen_na_reis', -1)}
                          className="w-8 h-8 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center hover:bg-gray-300 transition-colors"
                          disabled={saving}
                        >
                          <svg className="w-[40px] h-[40px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                          </svg>
                        </button>
                        <span className="text-lg font-semibold text-gray-800 min-w-[2rem] text-center">
                          {trip.stuur_survey_dagen_na_reis || 1}
                        </span>
                        <button
                          onClick={() => handleTripSettingChange('stuur_survey_dagen_na_reis', 1)}
                          className="w-8 h-8 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center hover:bg-gray-300 transition-colors"
                          disabled={saving}
                        >
                          <svg className="w-[40px] h-[40px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                          </svg>
                        </button>
                      </div>
                    </div>

                    {/* Auto deactiveer pelgrims aantal dagen na reis */}
                    <div className="flex items-center justify-between">
                      <label className="text-lg font-medium text-gray-700">Auto deactiveer pelgrims (dagen na reis)</label>
                      <div className="flex items-center space-x-3">
                        <button
                          onClick={() => handleTripSettingChange('auto_deactiveer_pelgrims_dagen_na_reis', -1)}
                          className="w-8 h-8 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center hover:bg-gray-300 transition-colors"
                          disabled={saving}
                        >
                          <svg className="w-[40px] h-[40px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                          </svg>
                        </button>
                        <span className="text-lg font-semibold text-gray-800 min-w-[2rem] text-center">
                          {trip.auto_deactiveer_pelgrims_dagen_na_reis ?? 14}
                        </span>
                        <button
                          onClick={() => handleTripSettingChange('auto_deactiveer_pelgrims_dagen_na_reis', 1)}
                          className="w-8 h-8 rounded-full bg-gray-200 text-gray-600 flex items-center justify-center hover:bg-gray-300 transition-colors"
                          disabled={saving}
                        >
                          <svg className="w-[40px] h-[40px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={showDeleteModal}
        title="Reis Verwijderen"
        message="Weet je zeker dat je deze reis wilt verwijderen? Dit kan niet ongedaan worden gemaakt. Typ 'verwijder' om te bevestigen."
        confirmationText="verwijder"
        requireTextInput={true}
        onConfirm={handleConfirmDelete}
        onCancel={handleCancelDelete}
        confirmButtonText="Verwijderen"
        cancelButtonText="Annuleren"
      />

      {/* Schedule Overwrite Confirmation Modal */}
      <ConfirmationModal
        isOpen={showScheduleOverwriteModal}
        title="Reisschema Overschrijven"
        message="Er is al een schema aangemaakt voor deze reis. Wil je het overschrijven?"
        confirmationText=""
        onConfirm={handleOverwriteSchedule}
        onCancel={() => setShowScheduleOverwriteModal(false)}
        confirmButtonText="Overschrijven"
        cancelButtonText="Annuleren"
        requireTextInput={false}
      />

      {/* Pilgrim Import Modal */}
      {trip && user && (
        <PilgrimImportModal
          isOpen={showImportModal}
          onClose={() => setShowImportModal(false)}
          tripId={trip.id}
          organisatieId={user.organisatie_id}
          onImportComplete={loadTrip}
        />
      )}

      {/* Add Pilgrim Choice Modal */}
      <StandardModal
        isOpen={showAddPilgrimChoiceModal}
        title="Pelgrim toevoegen aan reis"
        onClose={handleCloseChoiceModal}
        showCloseButton={false}
      >
        <div className="text-center">
          <p className="text-gray-800 text-lg mb-8">
            Hoe wil je pelgrims toevoegen aan deze reis?
          </p>
          
          <div className="flex justify-center space-x-4">
            <button
              onClick={handleManualAddChoice}
              className="px-8 py-3 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 font-medium transition-colors min-w-[180px]"
            >
              Handmatig toevoegen
            </button>
            <button
              onClick={handleImportChoice}
              className="px-8 py-3 text-yellow-500 bg-white border-2 border-yellow-500 rounded-lg hover:bg-yellow-50 font-medium transition-colors min-w-[180px]"
            >
              Importeren
            </button>
          </div>
        </div>
      </StandardModal>

      {/* Manual Add Pilgrim Modal */}
      <StandardModal
        isOpen={showManualAddModal}
        title="Pelgrim toevoegen aan reis"
        onClose={handleCloseManualAddModal}
        showCloseButton={false}
      >
        {availablePilgrims.length === 0 ? (
          <p className="text-gray-800 text-center text-lg">
            Alle pelgrims zijn al gekoppeld aan een reis.
          </p>
        ) : (
          <>
            <div className="mb-4">
              <input
                type="text"
                placeholder="Zoeken op naam..."
                className="w-full p-2 border border-gray-300 rounded-md"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="space-y-4 max-h-[400px] overflow-y-auto">
              {availablePilgrims
                .filter(pilgrim => 
                  searchQuery === '' || 
                  `${pilgrim.voornaam} ${pilgrim.achternaam}`.toLowerCase().includes(searchQuery.toLowerCase())
                )
                .sort((a, b) => {
                  // Sort by voornaam (first name) A-Z
                  const nameA = (a.voornaam || '').toLowerCase()
                  const nameB = (b.voornaam || '').toLowerCase()
                  return nameA.localeCompare(nameB)
                })
                .map((pilgrim) => (
                  <div
                    key={pilgrim.id}
                    className="flex items-center justify-between p-4 border border-gray-200 rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-yellow-400 rounded-full flex items-center justify-center">
                        <span className="text-gray-800 font-semibold text-lg">
                          {pilgrim.voornaam.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div>
                        <p className="font-medium text-gray-800">
                          {pilgrim.voornaam} {pilgrim.achternaam}
                        </p>
                        <p className="text-lg text-gray-500">{pilgrim.email}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleAddPilgrimToTrip(pilgrim.id)}
                      disabled={addingPilgrim === pilgrim.id}
                      className="bg-yellow-500 text-white px-4 py-2 rounded-lg hover:bg-yellow-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {addingPilgrim === pilgrim.id ? 'Toevoegen...' : 'Toevoegen'}
                    </button>
                  </div>
                ))}
            </div>
          </>
        )}
      </StandardModal>

      {/* Refresh Groups Confirmation Modal */}
      {showRefreshGroupsModal && (
        <div 
          className="fixed inset-0 flex items-center justify-center z-50" 
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.2)' }}
          onClick={handleCancelRefreshGroups}
        >
          <div 
            className="bg-white rounded-2xl shadow-xl max-w-2xl w-full mx-4 p-12"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-2xl font-semibold text-yellow-500 text-center mb-8">
              Groepen opnieuw indelen
            </h3>
            <p className="text-gray-800 text-center text-lg mb-12">
              Weet je zeker dat je alle groepen opnieuw wilt indelen? Alle bestaande groepen worden verwijderd en pelgrims worden opnieuw ingedeeld op basis van de huidige maximale groepsgrootte.
            </p>
            <div className="flex justify-center space-x-4">
              <button
                onClick={handleCancelRefreshGroups}
                disabled={refreshingGroups}
                className="px-8 py-3 text-yellow-500 bg-white border-2 border-yellow-500 rounded-lg hover:bg-yellow-50 disabled:opacity-50 font-medium transition-colors min-w-[140px]"
              >
                Annuleren
              </button>
              <button
                onClick={handleConfirmRefreshGroups}
                disabled={refreshingGroups}
                className="px-8 py-3 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 disabled:opacity-50 font-medium transition-colors min-w-[140px]"
              >
                {refreshingGroups ? "Bezig..." : "Opnieuw indelen"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Remove Pilgrim Confirmation Modal */}
      {pilgrimToRemove && (
        <div 
          className="fixed inset-0 flex items-center justify-center z-50" 
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.2)' }}
          onClick={handleCancelRemovePilgrim}
        >
          <div 
            className="bg-white rounded-2xl shadow-xl max-w-2xl w-full mx-4 p-12"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Title */}
            <h3 className="text-2xl font-semibold text-yellow-500 text-center mb-8">
              Pelgrim verwijderen uit reis
            </h3>
            
            {/* Message */}
            <p className="text-gray-800 text-center text-lg mb-12">
              Weet je zeker dat je de pelgrim uit deze reis wilt verwijderen?
            </p>
            
            {/* Buttons */}
            <div className="flex justify-center space-x-4">
              <button
                onClick={handleCancelRemovePilgrim}
                disabled={removingPilgrim !== null}
                className="px-8 py-3 text-yellow-500 bg-white border-2 border-yellow-500 rounded-lg hover:bg-yellow-50 disabled:opacity-50 font-medium transition-colors min-w-[140px]"
              >
                Annuleren
              </button>
              <button
                onClick={handleConfirmRemovePilgrim}
                disabled={removingPilgrim !== null}
                className="px-8 py-3 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 disabled:opacity-50 font-medium transition-colors min-w-[140px]"
              >
                {removingPilgrim ? 'Verwijderen...' : 'Verwijder'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Accommodation Modal */}
      <StandardModal
        isOpen={showDeleteAccommodationModal}
        title="Accommodatie verwijderen"
        onClose={() => {
          setShowDeleteAccommodationModal(false)
          setAccommodationsToDelete([])
          // Revert aantal_steden if user cancels
          if (editData._pendingAantalSteden) {
            setEditData({
              ...editData,
              aantal_steden: trip?.aantal_steden || 2,
              _pendingAantalSteden: undefined,
              _excessAccommodations: undefined
            })
          }
        }}
      >
        <div className="space-y-4">
          <p className="text-gray-700 mb-4">
            Selecteer welke accommodatie(s) u wilt verwijderen. U moet {editData._excessAccommodations || 1} accommodatie(s) verwijderen.
          </p>
          <div className="space-y-3 max-h-[400px] overflow-y-auto">
            {(() => {
              const currentAccommodations = editData.accommodations || trip?.accommodations || []
              return currentAccommodations.map((accommodation: any, index: number) => (
                <div
                  key={accommodation.id}
                  className={`p-4 border-2 rounded-lg cursor-pointer transition-colors ${
                    accommodationsToDelete.includes(accommodation.id)
                      ? 'border-red-500 bg-red-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                  onClick={() => {
                    if (accommodationsToDelete.includes(accommodation.id)) {
                      setAccommodationsToDelete(accommodationsToDelete.filter(id => id !== accommodation.id))
                    } else {
                      setAccommodationsToDelete([...accommodationsToDelete, accommodation.id])
                    }
                  }}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-gray-900">
                        Stad {index + 1}: {accommodation.city || 'Niet ingevuld'}
                      </p>
                      <p className="text-sm text-gray-600">
                        Hotel: {accommodation.hotel_name || 'Niet ingevuld'}
                      </p>
                    </div>
                    <div className="flex-shrink-0 ml-4">
                      <input
                        type="checkbox"
                        checked={accommodationsToDelete.includes(accommodation.id)}
                        onChange={() => {
                          if (accommodationsToDelete.includes(accommodation.id)) {
                            setAccommodationsToDelete(accommodationsToDelete.filter(id => id !== accommodation.id))
                          } else {
                            setAccommodationsToDelete([...accommodationsToDelete, accommodation.id])
                          }
                        }}
                        className="w-5 h-5 text-red-600 border-gray-300 rounded focus:ring-red-500"
                      />
                    </div>
                  </div>
                </div>
              ))
            })()}
          </div>
          <div className="flex justify-end space-x-3 mt-6 pt-4 border-t border-gray-200">
            <button
              onClick={() => {
                setShowDeleteAccommodationModal(false)
                setAccommodationsToDelete([])
                // Revert aantal_steden if user cancels
                if (editData._pendingAantalSteden) {
                  setEditData({
                    ...editData,
                    aantal_steden: trip?.aantal_steden || 2,
                    _pendingAantalSteden: undefined,
                    _excessAccommodations: undefined
                  })
                }
              }}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
            >
              Annuleren
            </button>
            <button
              onClick={() => {
                const excessCount = editData._excessAccommodations || 1
                if (accommodationsToDelete.length !== excessCount) {
                  setError(`U moet precies ${excessCount} accommodatie(s) selecteren om te verwijderen`)
                  return
                }
                
                // Remove selected accommodations from editData
                const remainingAccommodations = (editData.accommodations || trip?.accommodations || []).filter(
                  (acc: any) => !accommodationsToDelete.includes(acc.id)
                )
                
                // Mark accommodations for deletion (only if they have real IDs, not temporary ones)
                const realIdsToDelete = accommodationsToDelete.filter(id => !id.startsWith('new-'))
                setDeletedAccommodationIds(realIdsToDelete)
                
                // Update editData with remaining accommodations and final aantal_steden
                setEditData({
                  ...editData,
                  accommodations: remainingAccommodations,
                  aantal_steden: editData._pendingAantalSteden || editData.aantal_steden,
                  _pendingAantalSteden: undefined,
                  _excessAccommodations: undefined
                })
                
                setShowDeleteAccommodationModal(false)
                setAccommodationsToDelete([])
                setError(null)
              }}
              disabled={accommodationsToDelete.length !== (editData._excessAccommodations || 1)}
              className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Verwijderen ({accommodationsToDelete.length}/{editData._excessAccommodations || 1})
            </button>
          </div>
        </div>
      </StandardModal>
    </div>
  )
}
