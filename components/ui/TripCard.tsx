'use client'

import { useRouter } from 'next/navigation'

interface TripCardProps {
  trip: {
    id: string
    reisnaam: string
    startdatum: string
    einddatum: string
    guide_naam?: string
    aantal_pelgrims?: number
    hoofdstad?: string
    status?: string
    begeleider?: {
      id: string
      voornaam: string
      achternaam: string
    }
    trip_pilgrims?: Array<{ id: string }>
    trip_accommodations?: Array<{
      id: string
      city: string
      check_in_date: string
      check_out_date: string
    }>
  }
  showLocation?: boolean
  locationText?: string
}

export default function TripCard({ 
  trip, 
  showLocation = true, 
  locationText 
}: TripCardProps) {
  const router = useRouter()

  const handleClick = () => {
    router.push(`/dashboard/organisator/reizen/${trip.id}`)
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL')
  }

  const getCurrentLocation = () => {
    const today = new Date()
    today.setHours(0, 0, 0, 0) // Reset time to start of day

    // Check if trip is currently active (between start and end date OR status is 'op_reis')
    const startDate = new Date(trip.startdatum)
    const endDate = new Date(trip.einddatum)
    startDate.setHours(0, 0, 0, 0)
    endDate.setHours(0, 0, 0, 0)
    
    const isTripActive = trip.status === 'op_reis' || (today >= startDate && today <= endDate && trip.status !== 'gearchiveerd')
    
    // If trip is not active, show "Nog niet op reis"
    if (!isTripActive) {
      return 'Nog niet op reis'
    }

    // If no accommodations, show "Onbekend"
    if (!trip.trip_accommodations || trip.trip_accommodations.length === 0) {
      return 'Onbekend'
    }

    // Find the accommodation where today falls between check_in_date and check_out_date
    const currentAccommodation = trip.trip_accommodations.find(acc => {
      const checkIn = new Date(acc.check_in_date)
      const checkOut = new Date(acc.check_out_date)
      
      checkIn.setHours(0, 0, 0, 0)
      checkOut.setHours(0, 0, 0, 0)
      
      return today >= checkIn && today <= checkOut
    })

    return currentAccommodation ? currentAccommodation.city : 'Onbekend'
  }

  return (
    <div 
      className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 hover:shadow-md transition-shadow cursor-pointer"
      onClick={handleClick}
    >
      <div className="flex items-center justify-between">
        {/* Left Section - Trip Info */}
        <div className="flex-1">
          <h3 className="text-lg-custom font-semibold text-gray-800 mb-1">
            {trip.reisnaam}
          </h3>
          <p className="text-lg-custom text-gray-600">
            {formatDate(trip.startdatum)} t/m {formatDate(trip.einddatum)}
          </p>
        </div>

        {/* Right Section - Status/Metrics */}
        <div className="grid grid-cols-3 gap-12 mr-8">
          {/* Guide */}
          <div className="flex flex-col items-center justify-center min-w-[150px]">
            <div className="h-[63px] flex items-center justify-center mb-2">
              <img 
                src="/Guide_icon.png" 
                alt="Guide" 
                className="w-[66px] h-[56px]"
              />
            </div>
            <p className="text-lg-custom font-medium text-gray-600 text-center leading-tight">
              {trip.begeleider ? `${trip.begeleider.voornaam} ${trip.begeleider.achternaam}` : 'Geen begeleider'}
            </p>
          </div>

          {/* Pilgrim Count */}
          <div className="flex flex-col items-center justify-center min-w-[150px]">
            <div className="h-[63px] flex items-center justify-center mb-2">
              <img 
                src="/Pilgrims_icon.png" 
                alt="Pilgrims" 
                className="w-[67px] h-[63px]"
              />
            </div>
            <p className="text-lg-custom font-medium text-gray-600 text-center">
              {trip.trip_pilgrims ? trip.trip_pilgrims.length : 0}
            </p>
          </div>

          {/* Location/Status */}
          <div className="flex flex-col items-center justify-center min-w-[150px]">
            <div className="h-[63px] flex items-center justify-center mb-2">
              <img 
                src="/Location_icon.png" 
                alt="Location" 
                className="w-[50px] h-[50px]"
              />
            </div>
            <p className="text-lg-custom font-medium text-gray-600 text-center leading-tight">
              {locationText || getCurrentLocation()}
            </p>
          </div>
        </div>

        {/* Navigation Arrow */}
        <img 
          src="/Arrow_icon.png" 
          alt="Navigate" 
          className="w-[40px] h-[40px]"
        />
      </div>
    </div>
  )
}
