'use client'

import { Check, ChevronUp, ChevronDown, ImageIcon } from 'lucide-react'
import type { EventType } from '@/hooks/useBookingAnalytics'

interface RoomType {
  id: string
  room_type: string
  price_per_person: number
  is_bookable: boolean
  description_1?: string | null
  description_2?: string | null
  description_3?: string | null
  image_url?: string | null
}

interface RoomSelectionSectionProps {
  roomtypes: RoomType[]
  textColor?: string | null
  secondaryColor?: string | null
  backgroundColor?: string | null
  buttonColor?: string | null
  selectedRooms: Record<string, number>
  updateRoom: (roomTypeCountId: string, delta: number) => void
  isVolgeboekt?: boolean
  trackEvent?: (eventType: EventType, metadata?: Record<string, any>) => Promise<void>
}

export default function RoomSelectionSection({ 
  roomtypes, 
  textColor, 
  secondaryColor, 
  backgroundColor,
  buttonColor,
  selectedRooms,
  updateRoom,
  isVolgeboekt = false,
  trackEvent
}: RoomSelectionSectionProps) {
  // Filter alleen boekbare kamers (is_bookable kan null zijn, behandel null als true)
  const bookableRooms = roomtypes.filter(room => {
    // If is_bookable is explicitly false, exclude it
    // If is_bookable is null/undefined, include it (default behavior)
    return room.is_bookable !== false
  })

  if (bookableRooms.length === 0) {
    return null
  }

  return (
    <div>
      {/* Header */}
      <h2 
        className="text-2xl font-bold mb-6"
        style={{ color: textColor || '#000' }}
      >
        2. Kamerkeuze
      </h2>

      {/* Room Cards */}
      <div className="flex flex-col gap-6">
        {bookableRooms.map((room) => {
          // Use room.id as the key (this is the room_type_count_id)
          const roomTypeCountId = room.id
          const currentCount = selectedRooms[roomTypeCountId] || 0

          return (
            <div 
              key={roomTypeCountId}
              className="rounded-[32px] p-6 mb-6 flex flex-col md:flex-row gap-6 shadow-sm border border-gray-100/50"
              style={{ backgroundColor: secondaryColor || '#fff' }}
            >
              {/* A. IMAGE */}
              <div className="relative w-full md:w-48 h-40 shrink-0 rounded-2xl overflow-hidden bg-gray-100">
                {room.image_url ? (
                  <img 
                    src={room.image_url} 
                    alt={room.room_type || 'Kamerfoto'} 
                    className="w-full h-full object-cover" 
                  />
                ) : (
                  <div className="flex items-center justify-center h-full text-gray-300">
                    <ImageIcon className="w-12 h-12" />
                  </div>
                )}
              </div>

              {/* B. INFO */}
              <div className="flex-grow pt-2">
                <h3 
                  className="text-2xl font-bold mb-4"
                  style={{ color: textColor || '#000' }}
                >
                  {room.room_type}
                </h3>
                
                <div className="flex flex-col gap-2">
                  {[room.description_1, room.description_2, room.description_3].map((desc, i) => (
                    desc && (
                      <div key={i} className="flex items-center gap-3">
                        <Check className="w-5 h-5 shrink-0" style={{ color: buttonColor || textColor || '#000' }} />
                        <span className="text-lg" style={{ color: textColor || '#000' }}>{desc}</span>
                      </div>
                    )
                  ))}
                </div>
              </div>

              {/* C. PRICE & ACTION */}
              <div className="flex flex-row md:flex-col justify-between items-end pl-4">
                {/* Prijs */}
                <div className="text-right mb-4">
                  <div className="text-2xl font-bold" style={{ color: textColor || '#000' }}>
                    € {Math.round(room.price_per_person)}
                  </div>
                  <div className="text-sm opacity-60" style={{ color: textColor || '#000' }}>
                    Per persoon
                  </div>
                </div>

                {/* Counter */}
                <div 
                  className={`rounded-2xl px-5 py-3 flex items-center gap-4 ${isVolgeboekt ? 'opacity-50' : ''}`}
                  style={{ backgroundColor: backgroundColor || '#f3f4f6' }}
                >
                  <span className="text-2xl font-bold w-6 text-center" style={{ color: textColor || '#000' }}>
                    {currentCount}
                  </span>
                  <div className="flex flex-col gap-1">
                    <button 
                      onClick={() => {
                        updateRoom(roomTypeCountId, 1)
                        // Track interaction_rooms when delta > 0
                        if (trackEvent) {
                          trackEvent('interaction_rooms', { roomTypeCountId, roomType: room.room_type, delta: 1 }).catch(console.error)
                        }
                      }}
                      className={`hover:opacity-60 transition-opacity ${isVolgeboekt ? 'opacity-50 cursor-not-allowed' : ''}`}
                      type="button"
                      disabled={isVolgeboekt}
                    >
                      <ChevronUp className="w-5 h-5" style={{ color: textColor || '#000' }} />
                    </button>
                    <button 
                      onClick={() => updateRoom(roomTypeCountId, -1)}
                      className="hover:opacity-60 transition-opacity"
                      disabled={isVolgeboekt || currentCount === 0}
                      type="button"
                    >
                      <ChevronDown 
                        className="w-5 h-5" 
                        style={{ 
                          color: textColor || '#000', 
                          opacity: (isVolgeboekt || currentCount === 0) ? 0.3 : 1 
                        }} 
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

