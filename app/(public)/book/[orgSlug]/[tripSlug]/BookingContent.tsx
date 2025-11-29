'use client'

interface BookingData {
  organisation: {
    id: string
    name: string
    slug: string
    branding?: any
  }
  trip: {
    id: string
    slug: string
    title: string
    startDate: string | null
    endDate: string | null
    isBookable: boolean
    enableBookingUrl: boolean
    isSoldOut: boolean
  }
  roomtypes: any[]
  extras: any[]
  settings: any
}

type Tab = 'prijzen' | 'reisinformatie' | 'faq'

interface BookingContentProps {
  bookingData: BookingData
  activeTab: Tab
}

export default function BookingContent({ bookingData, activeTab }: BookingContentProps) {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {activeTab === 'prijzen' && (
        <div className="text-center text-gray-600">
          Booking form will be implemented here
        </div>
      )}
      {activeTab === 'reisinformatie' && (
        <div className="text-center text-gray-600">
          Reisinformatie content will be implemented here
        </div>
      )}
      {activeTab === 'faq' && (
        <div className="text-center text-gray-600">
          FAQ content will be implemented here
        </div>
      )}
    </div>
  )
}

