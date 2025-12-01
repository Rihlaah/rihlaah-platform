'use client'

import { useState } from 'react'

interface BookingSummaryProps {
  tripName: string
  startDate: string | null
  endDate: string | null
  durationDays: number
  personsConfig: any
  travelers: Record<string, number>
  roomtypes: any[]
  selectedRooms: Record<string, number>
  extras: any[]
  selectedExtras: Record<string, number>
  backgroundColor?: string | null
  buttonColor?: string | null
  textColor?: string | null
  depositEnabled: boolean
  depositPercentage: number | null
  totalTravelers: number
  totalSelectedSpots: number
}

export default function BookingSummary({
  tripName,
  startDate,
  endDate,
  durationDays,
  personsConfig,
  travelers,
  roomtypes,
  selectedRooms,
  extras,
  selectedExtras,
  backgroundColor,
  buttonColor,
  textColor,
  depositEnabled,
  depositPercentage,
  totalTravelers,
  totalSelectedSpots
}: BookingSummaryProps) {
  const [paymentMethod, setPaymentMethod] = useState<'full' | 'deposit'>('full')

  // Parse personsConfig to get list of person types
  const getPersonsList = () => {
    if (!personsConfig) {
      return [
        { name: 'Volwassenen', description: 'Vanaf 12 jaar' },
        { name: 'Kinderen', description: '2 t/m 11 jaar' },
        { name: "Baby's", description: '0 t/m 1 jaar' }
      ]
    }

    let parsed: any = personsConfig
    if (typeof personsConfig === 'string') {
      try {
        parsed = JSON.parse(personsConfig)
      } catch (e) {
        return []
      }
    }

    if (Array.isArray(parsed)) {
      return parsed
        .filter((person: any) => person.active !== false)
        .sort((a: any, b: any) => {
          const orderA = a.sortOrder ?? a.order ?? 999
          const orderB = b.sortOrder ?? b.order ?? 999
          return orderA - orderB
        })
    }

    return []
  }

  const personsList = getPersonsList()

  // Format date
  const formatDate = (dateString: string | null): string => {
    if (!dateString) return ''
    try {
      const date = new Date(dateString)
      return date.toLocaleDateString('nl-NL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      })
    } catch {
      return dateString
    }
  }

  // Calculate subtotal
  const subTotal = 
    // Kamers (Aantal kamers * Prijs p.p.)
    Object.entries(selectedRooms).reduce((acc, [id, count]) => {
      const room = roomtypes.find(r => r.id === id)
      return acc + (count * (room?.price_per_person || 0))
    }, 0) +
    // Extra's
    Object.entries(selectedExtras).reduce((acc, [key, count]) => {
      // Extract index from key format: extra-{index}-{code/id/name}
      const match = key.match(/^extra-(\d+)-/)
      if (match) {
        const index = parseInt(match[1])
        // Filter active extras and get unique ones (same logic as rendering)
        const activeExtras = extras.filter(extra => extra.is_active !== false)
        const seen = new Map<string, { extra: any, originalIndex: number }>()
        activeExtras.forEach((extra, idx) => {
          const identifier = extra.code || extra.id || extra.name || `unnamed-${idx}`
          if (!seen.has(identifier)) {
            seen.set(identifier, { extra, originalIndex: idx })
          }
        })
        const uniqueExtras = Array.from(seen.values())
        const found = uniqueExtras.find(({ originalIndex }) => originalIndex === index)
        const extra = found?.extra
        
        if (extra) {
          const price = extra.price_per_person || extra.unit_price || 0
          const priceType = extra.price_type || 'per_person'
          
          if (priceType === 'per_booking') {
            // Per booking: just add once if count > 0
            if (count > 0) {
              return acc + price
            }
          } else {
            // Per person: multiply by count
            return acc + (count * price)
          }
        }
      }
      return acc
    }, 0)

  const discount = 0 // Hardcoded for now
  const total = subTotal - discount

  return (
    <div className="w-full">
      {/* Header (Buiten de kaart, net als andere secties) */}
      <h2 
        className="text-2xl font-bold mb-6"
        style={{ color: textColor || '#000' }}
      >
        &nbsp;&nbsp;&nbsp;Boekingssamenvatting
      </h2>

      {/* Ticket Card */}
      <div 
        className="bg-white rounded-[32px] shadow-2xl p-8 w-full"
      >
        <div className="bg-white rounded-2xl p-6 pt-3">
        {/* Reisnaam */}
        <h3 className="text-2xl font-bold text-center mb-2" style={{ color: textColor || '#000' }}>
          {tripName}
        </h3>

        {/* Divider */}
        <div className="border-b-2 border-dashed border-gray-200 my-3"></div>

        {/* Reisdata */}
        <div className="mb-4">
          <h4 className="font-bold text-lg mb-3" style={{ color: textColor || '#000' }}>Reisdata</h4>
          <div className="space-y-2 text-lg">
            <div className="flex justify-between">
              <span className="text-gray-600">Aantal dagen:</span>
              <span className="font-medium" style={{ color: textColor || '#000' }}>{durationDays}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Heenreis:</span>
              <span className="font-medium" style={{ color: textColor || '#000' }}>{formatDate(startDate)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Terugreis:</span>
              <span className="font-medium" style={{ color: textColor || '#000' }}>{formatDate(endDate)}</span>
            </div>
          </div>
        </div>

        {/* Personen */}
        <div className="mb-4">
          <h4 className="font-bold text-lg mb-3" style={{ color: textColor || '#000' }}>Personen</h4>
          <div className="space-y-2 text-lg">
            {personsList.map((person: any) => {
              const count = travelers[person.name] || 0
              return (
                <div key={person.name} className="flex justify-between">
                  <span className="text-gray-600">{person.name}:</span>
                  <span className="font-medium" style={{ color: textColor || '#000' }}>{count}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Kamers */}
        <div className="mb-4">
          <h4 className="font-bold text-lg mb-3" style={{ color: textColor || '#000' }}>Kamers</h4>
          <div className="space-y-2 text-lg">
            {roomtypes.map((room) => {
              const quantity = selectedRooms[room.room_type_count_id || room.id] || 0
              return (
                <div key={room.id} className="flex justify-between">
                  <span className="text-gray-600">{room.room_type}:</span>
                  <span className="font-medium" style={{ color: textColor || '#000' }}>{quantity}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Extra's */}
        {(() => {
          // Filter active extras and remove duplicates based on code/id/name
          // Use same logic as ExtrasSection
          const activeExtras = extras.filter(extra => extra.is_active !== false)
          
          // Remove duplicates by creating a map based on identifier
          const seen = new Map<string, { extra: any, originalIndex: number }>()
          activeExtras.forEach((extra, index) => {
            const identifier = extra.code || extra.id || extra.name || `unnamed-${index}`
            if (!seen.has(identifier)) {
              seen.set(identifier, { extra, originalIndex: index })
            }
          })
          
          const uniqueExtras = Array.from(seen.values())

          if (uniqueExtras.length === 0) {
            return null
          }

          return (
            <div className="mb-4">
              <h4 className="font-bold text-lg mb-3" style={{ color: textColor || '#000' }}>Extra's</h4>
              <div className="space-y-2 text-lg">
                {uniqueExtras.map(({ extra, originalIndex }) => {
                  // Use same key logic as ExtrasSection
                  const extraKey = `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`
                  const quantity = selectedExtras[extraKey] || 0
                  return (
                    <div key={extraKey} className="flex justify-between">
                      <span className="text-gray-600">{extra.name}:</span>
                      <span className="font-medium" style={{ color: textColor || '#000' }}>{quantity}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })()}

        {/* Prijsblok */}
        <div 
          className="rounded-xl p-6 mt-6"
          style={{ backgroundColor: backgroundColor || '#f3f4f6' }}
        >
          <div className="space-y-3 mb-4">
            <div className="flex justify-between text-lg">
              <span className="text-gray-700">Subtotaal</span>
              <span className="font-medium" style={{ color: textColor || '#000' }}>€ {Math.round(subTotal)}</span>
            </div>
            <div className="flex justify-between text-lg">
              <span className="text-gray-700">Korting</span>
              <span className="font-medium" style={{ color: textColor || '#000' }}>- € {Math.round(discount)}</span>
            </div>
            <div className="border-t border-gray-300 pt-3 mt-3">
              <div className="flex justify-between">
                <span className="font-bold text-lg" style={{ color: textColor || '#000' }}>Totaal</span>
                <span className="font-bold text-lg" style={{ color: textColor || '#000' }}>€ {Math.round(total)}</span>
              </div>
            </div>
          </div>

          {/* Betaalopties */}
          <div className="mt-6 space-y-3">
            {depositEnabled && depositPercentage && (
              <label className="flex items-center cursor-pointer">
                <input
                  type="radio"
                  name="paymentMethod"
                  value="deposit"
                  checked={paymentMethod === 'deposit'}
                  onChange={() => setPaymentMethod('deposit')}
                  className="sr-only"
                />
                <div className={`w-5 h-5 rounded-full border-2 mr-3 flex items-center justify-center ${
                  paymentMethod === 'deposit' 
                    ? 'border-gray-600' 
                    : 'border-gray-300'
                }`}>
                  {paymentMethod === 'deposit' && (
                    <div 
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: buttonColor || textColor || '#000' }}
                    />
                  )}
                </div>
                <span className="text-lg text-gray-700">
                  Aanbetaling ({depositPercentage}%)
                </span>
              </label>
            )}
            <label className="flex items-center cursor-pointer">
              <input
                type="radio"
                name="paymentMethod"
                value="full"
                checked={paymentMethod === 'full'}
                onChange={() => setPaymentMethod('full')}
                className="sr-only"
              />
              <div className={`w-5 h-5 rounded-full border-2 mr-3 flex items-center justify-center ${
                paymentMethod === 'full' 
                  ? 'border-gray-600' 
                  : 'border-gray-300'
              }`}>
                {paymentMethod === 'full' && (
                  <div 
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: buttonColor || '#000' }}
                  />
                )}
              </div>
              <span className="text-lg text-gray-700">Volledig betalen</span>
            </label>
          </div>
        </div>

        {/* Boeken Button */}
        <button
          className={`w-full py-4 rounded-xl text-white font-bold text-xl mt-6 transition-transform active:scale-[0.98] ${
            totalTravelers === 0 || totalSelectedSpots !== totalTravelers ? 'opacity-50 cursor-not-allowed' : ''
          }`}
          style={{ backgroundColor: buttonColor || '#000' }}
          disabled={totalTravelers === 0 || totalSelectedSpots !== totalTravelers}
        >
          Boeken
        </button>
        </div>
      </div>
    </div>
  )
}

