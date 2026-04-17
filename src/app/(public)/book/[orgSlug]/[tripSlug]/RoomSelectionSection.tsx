'use client';

import Image from 'next/image';

import { Check, ChevronDown, ChevronUp, ImageIcon } from 'lucide-react';

import type { EventType } from '@/hooks/useBookingAnalytics';

interface RoomType {
  id: string;
  room_type?: string;
  price_per_person?: number;
  is_bookable?: boolean;
  description_1?: string | null;
  description_2?: string | null;
  description_3?: string | null;
  image_url?: string | null;
}

interface RoomSelectionSectionProps {
  roomtypes: RoomType[];
  textColor?: string | null;
  secondaryColor?: string | null;
  backgroundColor?: string | null;
  buttonColor?: string | null;
  selectedRooms: Record<string, number>;
  updateRoom: (roomTypeCountId: string, delta: number) => void;
  isVolgeboekt?: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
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
  trackEvent,
}: RoomSelectionSectionProps) {
  // Filter alleen boekbare kamers (is_bookable kan null zijn, behandel null als true)
  const bookableRooms = roomtypes.filter((room) => {
    // If is_bookable is explicitly false, exclude it
    // If is_bookable is null/undefined, include it (default behavior)
    return room.is_bookable !== false;
  });

  if (bookableRooms.length === 0) {
    return null;
  }

  return (
    <div>
      {/* Header */}
      <h2 className="mb-6 text-2xl font-bold" style={{ color: textColor || '#000' }}>
        2. Kamerkeuze
      </h2>

      {/* Room Cards */}
      <div className="flex flex-col gap-6">
        {bookableRooms.map((room) => {
          // Use room.id as the key (this is the room_type_count_id)
          const roomTypeCountId = room.id;
          const currentCount = selectedRooms[roomTypeCountId] || 0;

          return (
            <div
              key={roomTypeCountId}
              className="mb-6 flex flex-col gap-6 rounded-[32px] border border-gray-100/50 p-6 shadow-sm md:flex-row"
              style={{ backgroundColor: secondaryColor || '#fff' }}
            >
              {/* A. IMAGE */}
              <div className="relative h-40 w-full shrink-0 overflow-hidden rounded-2xl bg-gray-100 md:w-48">
                {room.image_url ? (
                  <Image
                    src={room.image_url}
                    alt={room.room_type || 'Kamerfoto'}
                    fill
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-gray-300">
                    <ImageIcon className="h-12 w-12" />
                  </div>
                )}
              </div>

              {/* B. INFO */}
              <div className="flex-grow pt-2">
                <h3 className="mb-4 text-2xl font-bold" style={{ color: textColor || '#000' }}>
                  {room.room_type}
                </h3>

                <div className="flex flex-col gap-2">
                  {[room.description_1, room.description_2, room.description_3].map(
                    (desc, i) =>
                      desc && (
                        <div key={i} className="flex items-center gap-3">
                          <Check
                            className="h-5 w-5 shrink-0"
                            style={{ color: buttonColor || textColor || '#000' }}
                          />
                          <span className="text-lg" style={{ color: textColor || '#000' }}>
                            {desc}
                          </span>
                        </div>
                      ),
                  )}
                </div>
              </div>

              {/* C. PRICE & ACTION */}
              <div className="flex flex-row items-end justify-between pl-4 md:flex-col">
                {/* Prijs */}
                <div className="mb-4 text-right">
                  <div className="text-2xl font-bold" style={{ color: textColor || '#000' }}>
                    € {Math.round(room.price_per_person || 0)}
                  </div>
                  <div className="text-sm opacity-60" style={{ color: textColor || '#000' }}>
                    Per persoon
                  </div>
                </div>

                {/* Counter */}
                <div
                  className={`flex items-center gap-4 rounded-2xl px-5 py-3 ${isVolgeboekt ? 'opacity-50' : ''}`}
                  style={{ backgroundColor: backgroundColor || '#f3f4f6' }}
                >
                  <span
                    className="w-6 text-center text-2xl font-bold"
                    style={{ color: textColor || '#000' }}
                  >
                    {currentCount}
                  </span>
                  <div className="flex flex-col gap-1">
                    <button
                      onClick={() => {
                        updateRoom(roomTypeCountId, 1);
                        // Track interaction_rooms when delta > 0
                        if (trackEvent) {
                          trackEvent('interaction_rooms', {
                            roomTypeCountId,
                            roomType: room.room_type,
                            delta: 1,
                          }).catch(() => {});
                        }
                      }}
                      className={`transition-opacity hover:opacity-60 ${isVolgeboekt ? 'cursor-not-allowed opacity-50' : ''}`}
                      type="button"
                      disabled={isVolgeboekt}
                    >
                      <ChevronUp className="h-5 w-5" style={{ color: textColor || '#000' }} />
                    </button>
                    <button
                      onClick={() => updateRoom(roomTypeCountId, -1)}
                      className="transition-opacity hover:opacity-60"
                      disabled={isVolgeboekt || currentCount === 0}
                      type="button"
                    >
                      <ChevronDown
                        className="h-5 w-5"
                        style={{
                          color: textColor || '#000',
                          opacity: isVolgeboekt || currentCount === 0 ? 0.3 : 1,
                        }}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
