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

  return (
    <div 
      className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 hover:shadow-md transition-shadow cursor-pointer"
      onClick={handleClick}
    >
      <div className="flex items-center justify-between">
        {/* Left Section - Trip Info */}
        <div className="flex-1">
          <h3 className="text-lg font-semibold text-gray-800 mb-1">
            {trip.reisnaam}
          </h3>
          <p className="text-sm text-gray-600">
            {formatDate(trip.startdatum)} t/m {formatDate(trip.einddatum)}
          </p>
        </div>

        {/* Right Section - Status/Metrics */}
        <div className="flex items-center space-x-8">
          {/* Guide */}
          <div className="text-center">
            <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto mb-1">
              <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
              </svg>
            </div>
            <p className="text-xs text-gray-600">
              {trip.guide_naam || 'Geen begeleider'}
            </p>
          </div>

          {/* Pilgrim Count */}
          <div className="text-center">
            <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto mb-1">
              <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3z" />
              </svg>
            </div>
            <p className="text-xs text-gray-600">
              {trip.aantal_pelgrims || 0}
            </p>
          </div>

          {/* Location/Status */}
          <div className="text-center">
            <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto mb-1">
              <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
              </svg>
            </div>
            <p className="text-xs text-gray-600">
              {locationText || trip.hoofdstad || 'Onbekend'}
            </p>
          </div>
        </div>

        {/* Navigation Arrow */}
        <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
      </div>
    </div>
  )
}
