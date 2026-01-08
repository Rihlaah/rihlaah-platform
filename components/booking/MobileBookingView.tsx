'use client'

import { useState, useEffect } from 'react'
import Image from 'next/image'
import { DesktopBookingViewProps } from './DesktopBookingView'

type Tab = 'booking' | 'info' | 'faq'

// Helper function to get array of days between start and end date
function getDaysArray(startStr: string, endStr: string): Date[] {
  const arr: Date[] = []
  const [sY, sM, sD] = startStr.split('-').map(Number)
  const [eY, eM, eD] = endStr.split('-').map(Number)
  
  const dt = new Date(sY, sM - 1, sD, 12, 0, 0)
  const endDt = new Date(eY, eM - 1, eD, 12, 0, 0)
  
  while (dt <= endDt) {
    arr.push(new Date(dt))
    dt.setDate(dt.getDate() + 1)
  }
  return arr
}

// Helper to convert date to YYYY-MM-DD string
const toYMD = (d: string | Date): string => {
  let date: Date
  if (typeof d === 'string') {
    const [y, m, dayNum] = d.split('T')[0].split('-').map(Number)
    date = new Date(y, m - 1, dayNum, 12, 0, 0)
  } else {
    date = d
  }
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export default function MobileBookingView({
  trip,
  formattedStartDate,
  formattedEndDate,
  durationDays,
  headerImageUrl,
  secondaryColor,
  textColor,
  backgroundColor,
  buttonColor,
  headerBackgroundColor,
  minPrice,
  formattedPrice,
  modalConfig,
  longInfo,
  faq,
  flights,
  accommodations,
  transport,
  activities,
  personsConfig,
  depositEnabled,
  depositPercentage,
  paymentProviders,
  roomtypes,
  extras,
  tripId,
  organisationId,
}: DesktopBookingViewProps) {
  // Tab state
  const [activeTab, setActiveTab] = useState<Tab>('booking')
  
  // State voor travelers, rooms, extras
  const [travelers, setTravelers] = useState<Record<string, number>>({})
  const [selectedRooms, setSelectedRooms] = useState<Record<string, number>>({})
  const [selectedExtras, setSelectedExtras] = useState<Record<string, number>>({})
  
  // Initialize travelers state based on personsConfig
  useEffect(() => {
    if (!personsConfig) {
      const defaultPersons = ['Volwassenen', 'Kinderen', "Baby's"]
      const initial: Record<string, number> = {}
      defaultPersons.forEach((name) => {
        initial[name] = 0
      })
      setTravelers(initial)
      return
    }

    let parsed: any = personsConfig
    if (typeof personsConfig === 'string') {
      try {
        parsed = JSON.parse(personsConfig)
      } catch (e) {
        return
      }
    }

    if (Array.isArray(parsed)) {
      const filtered = parsed
        .filter((person: any) => person.active !== false)
        .sort((a: any, b: any) => {
          const orderA = a.sortOrder ?? a.order ?? 999
          const orderB = b.sortOrder ?? b.order ?? 999
          return orderA - orderB
        })
      
      const initial: Record<string, number> = {}
      filtered.forEach((person: any) => {
        initial[person.name] = 0
      })
      setTravelers(initial)
    }
  }, [personsConfig])

  // Helper om traveler count te updaten
  const updateTraveler = (name: string, delta: number) => {
    setTravelers((prev) => {
      const current = prev[name] || 0
      const newValue = Math.max(0, current + delta)
      return { ...prev, [name]: newValue }
    })
  }

  // Helper om room count te updaten
  const updateRoom = (roomTypeCountId: string, delta: number) => {
    setSelectedRooms((prev) => {
      const current = prev[roomTypeCountId] || 0
      const newValue = Math.max(0, current + delta)
      return { ...prev, [roomTypeCountId]: newValue }
    })
  }

  // Helper om extra count te updaten
  const updateExtra = (code: string, delta: number) => {
    setSelectedExtras((prev) => {
      const current = prev[code] || 0
      const newValue = Math.max(0, current + delta)
      return { ...prev, [code]: newValue }
    })
  }

  // Calculate prices
  const calculatePrices = () => {
    const subTotal = 
      // Kamers (Aantal kamers * Prijs p.p.)
      Object.entries(selectedRooms).reduce((acc, [id, count]) => {
        const room = roomtypes.find(r => r.id === id)
        return acc + (count * (room?.price_per_person || 0))
      }, 0) +
      // Extra's
      Object.entries(selectedExtras).reduce((acc, [key, count]) => {
        const match = key.match(/^extra-(\d+)-/)
        if (match) {
          const index = parseInt(match[1])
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
              if (count > 0) {
                return acc + price
              }
            } else {
              return acc + (count * price)
            }
          }
        }
        return acc
      }, 0)

    const discount = 0
    const total = subTotal - discount

    return { subTotal, discount, total }
  }

  // Format currency
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount)
  }

  // Get persons list for rendering
  const getPersonsList = () => {
    if (!personsConfig) {
      return [
        { name: 'Volwassenen', description: 'Vanaf 12 jaar', active: true, sortOrder: 1 },
        { name: 'Kinderen', description: '2 t/m 11 jaar', active: true, sortOrder: 2 },
        { name: "Baby's", description: '0 t/m 1 jaar', active: true, sortOrder: 3 }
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

  // Timeline data
  const days = trip.startdatum && trip.einddatum 
    ? getDaysArray(trip.startdatum, trip.einddatum)
    : []

  // Determine important dates for timeline
  const importantDates = new Set<string>()
  if (trip.startdatum) importantDates.add(toYMD(trip.startdatum))
  if (trip.einddatum) importantDates.add(toYMD(trip.einddatum))
  accommodations?.forEach((acc: any) => {
    if (acc.check_in_date) importantDates.add(toYMD(acc.check_in_date))
  })
  activities?.forEach((act: any) => {
    if (act.datum) importantDates.add(toYMD(act.datum))
  })
  transport?.filter((t: any) => t.route_name && t.route_name.startsWith('Hotel') && t.route_name.includes(' > Hotel')).forEach((t: any) => {
    if (t.transport_date) importantDates.add(toYMD(t.transport_date))
  })

  // Extract features from modalConfig (max 4 for mobile)
  const features = [1, 2, 3, 4]
    .map((num) => (modalConfig as any)?.[`text_field_${num}`])
    .filter(Boolean)
    .slice(0, 4)

  // Format min price for display
  const formattedMinPrice = formattedPrice

  const personsList = getPersonsList()

  return (
    <div className="pb-32">
      {/* 1. HERO SECTIE (Unieke Split View) */}
      <div className="px-4 py-4">
        <div className="grid grid-cols-2 gap-3 h-[280px]">
          {/* LINKS: Foto (Hoog & Smal) */}
          <div className="relative w-full h-full rounded-[22px] overflow-hidden shadow-sm z-10 bg-white">
            {headerImageUrl ? (
              <Image
                src={headerImageUrl}
                alt="Trip"
                fill
                className="object-cover rounded-[22px]"
                priority
                sizes="(max-width: 768px) 50vw, 33vw"
              />
            ) : (
              <div className="w-full h-full bg-gray-200 flex items-center justify-center text-gray-400">
                Geen afbeelding
              </div>
            )}
          </div>

          {/* RECHTS: Info Card (Wit) */}
          <div className="bg-white rounded-[22px] overflow-hidden p-3 shadow-md flex flex-col justify-between h-full">
            <div>
              <h1 className="text-lg font-bold leading-tight mb-1">{trip.reisnaam}</h1>
              <p className="text-xs text-gray-500 mb-2">
                {formattedStartDate} t/m {formattedEndDate}
              </p>

              {/* Features (vinkjes) */}
              <div className="space-y-1">
                {features.map((text, index) => (
                  <div key={index} className="flex items-start gap-1.5">
                    {/* Check Icon */}
                    <div className="mt-0.5 shrink-0">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-3 h-3"
                        style={{ color: buttonColor || '#000' }}
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </div>
                    {/* Tekst */}
                    <span className="text-xs text-gray-700 line-clamp-1">
                      {text}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Prijs Blokje */}
            {minPrice > 0 && (
              <div 
                className="mt-auto rounded-xl p-2 flex items-center justify-between"
                style={{ backgroundColor: backgroundColor || '#fdf8f6' }}
              >
                {/* LINKS: Label */}
                <div 
                  className="font-bold text-[10px] uppercase tracking-wide leading-tight mr-1"
                  style={{ color: buttonColor || '#b8860b' }}
                >
                  {(modalConfig as any)?.promotion_label || "Dikste deal!"}
                </div>

                {/* RECHTS: Stack (Onder elkaar) */}
                <div className="text-right flex flex-col justify-center">
                  <span 
                    className="text-[9px] leading-none mb-0.5"
                    style={{ color: buttonColor || '#b8860b', opacity: 0.8 }}
                  >
                    vanaf p.p.
                  </span>
                  {/* Prijsregel (Flex row om euroteken en bedrag naast elkaar te dwingen) */}
                  <div 
                    className="flex items-baseline justify-end gap-0.5"
                    style={{ color: buttonColor || '#b8860b' }}
                  >
                    <span className="text-sm font-bold">€</span>
                    <span className="text-lg font-bold">{formattedMinPrice}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. TABS */}
      <div className="border-b border-gray-200 px-4">
        <nav className="flex gap-6" aria-label="Tabs">
          <button
            onClick={() => setActiveTab('booking')}
            className={`py-3 text-sm font-medium transition-colors ${
              activeTab === 'booking'
                ? 'text-gray-900 border-b-2'
                : 'text-gray-500'
            }`}
            style={{
              ...(activeTab === 'booking' ? { borderColor: buttonColor || '#000' } : {})
            }}
          >
            Prijzen en boeken
          </button>
          <button
            onClick={() => setActiveTab('info')}
            className={`py-3 text-sm font-medium transition-colors ${
              activeTab === 'info'
                ? 'text-gray-900 border-b-2'
                : 'text-gray-500'
            }`}
            style={{
              ...(activeTab === 'info' ? { borderColor: buttonColor || '#000' } : {})
            }}
          >
            Reisinformatie
          </button>
          <button
            onClick={() => setActiveTab('faq')}
            className={`py-3 text-sm font-medium transition-colors ${
              activeTab === 'faq'
                ? 'text-gray-900 border-b-2'
                : 'text-gray-500'
            }`}
            style={{
              ...(activeTab === 'faq' ? { borderColor: buttonColor || '#000' } : {})
            }}
          >
            Veelgestelde vragen
          </button>
        </nav>
      </div>

      {/* 3. TAB CONTENT */}
      {activeTab === 'booking' && (
        <div className="mt-4">
          {/* Tijdlijn Sectie */}
          <div className="mb-6">
            <h2 className="font-bold text-lg mb-2 px-4">Zo ziet uw reis eruit</h2>
            <div className="flex overflow-x-auto gap-2 px-4 pb-4 no-scrollbar">
              {days.map((day, index) => {
                const dateStr = toYMD(day)
                const isImportant = importantDates.has(dateStr)
                const dayStr = day.toLocaleDateString('nl-NL', { day: '2-digit', month: 'short' }).toLowerCase()
                
                // Find items for this day
                const dayFlights = flights?.filter((f: any) => {
                  if (f.flight_type === 'heen' || f.flight_type === 'heenreis') {
                    return toYMD(trip.startdatum) === dateStr
                  }
                  if (f.flight_type === 'terug' || f.flight_type === 'terugreis') {
                    return toYMD(trip.einddatum) === dateStr
                  }
                  return false
                }) || []
                
                const dayAccommodations = accommodations?.filter((acc: any) => {
                  if (!acc.check_in_date) return false
                  return toYMD(acc.check_in_date) === dateStr
                }) || []
                
                const dayActivities = activities?.filter((act: any) => {
                  if (!act.datum) return false
                  return toYMD(act.datum) === dateStr
                }) || []

                return (
                  <div
                    key={index}
                    className="flex-shrink-0 w-24 bg-white rounded-lg p-2 shadow-sm border border-gray-100"
                    style={{
                      backgroundColor: isImportant ? (buttonColor || '#fbbf24') : '#f9fafb',
                      borderColor: isImportant ? (buttonColor || '#fbbf24') : '#e5e7eb'
                    }}
                  >
                    {isImportant && (
                      <div className="text-xs font-semibold text-center mb-2 text-white">
                        {dayStr}
                      </div>
                    )}
                    <div className="space-y-1">
                      {dayFlights.length > 0 && (
                        <div className="text-[10px] text-white font-medium">✈️ Vlucht</div>
                      )}
                      {dayAccommodations.length > 0 && (
                        <div className="text-[10px] text-white font-medium">🏨 Verblijf</div>
                      )}
                      {dayActivities.length > 0 && (
                        <div className="text-[10px] text-white font-medium">🎯 Activiteit</div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Personen Sectie */}
          <div className="mb-6">
            <h2 className="font-bold text-lg mb-3 px-4">1. Aantal personen</h2>
            <div className="space-y-3">
              {personsList.map((person: any, index: number) => {
                const currentValue = travelers[person.name] || 0

                return (
                  <div
                    key={index}
                    className="mx-4 mb-3 bg-white rounded-xl p-4 shadow-sm border border-gray-100 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-gray-900">{person.name}</div>
                      {person.description && (
                        <div className="text-xs text-gray-500">{person.description}</div>
                      )}
                    </div>

                    {/* Verticale Teller (Grijs vlakje) */}
                    <div className="bg-gray-100 rounded-lg flex flex-col items-center justify-center w-10 h-16">
                      <button
                        onClick={() => updateTraveler(person.name, 1)}
                        className="h-1/3 w-full flex items-center justify-center text-gray-600 hover:bg-gray-200 rounded-t-lg transition-colors"
                        type="button"
                      >
                        <span className="text-lg">^</span>
                      </button>
                      <div className="h-1/3 flex items-center justify-center font-bold text-sm text-gray-900">
                        {currentValue}
                      </div>
                      <button
                        onClick={() => updateTraveler(person.name, -1)}
                        className="h-1/3 w-full flex items-center justify-center text-gray-600 hover:bg-gray-200 rounded-b-lg transition-colors disabled:opacity-30"
                        type="button"
                        disabled={currentValue <= 0}
                      >
                        <span className="text-lg">v</span>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Kamerkeuze Sectie */}
          {roomtypes && roomtypes.filter((room: any) => room.is_bookable !== false).length > 0 && (
            <div className="mb-6">
              <h2 className="font-bold text-lg mb-3 px-4 mt-6">2. Kamerkeuze</h2>
              <div className="space-y-4">
                {roomtypes
                  .filter((room: any) => room.is_bookable !== false)
                  .map((room: any) => {
                    const roomTypeCountId = room.id
                    const currentCount = selectedRooms[roomTypeCountId] || 0
                    const price = room.price_per_person || 0

                    return (
                      <div
                        key={roomTypeCountId}
                        className="mx-4 mb-4 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex h-28"
                      >
                        {/* LINKS: Foto */}
                        <div className="w-24 h-full relative shrink-0">
                          {room.image_url ? (
                            <Image
                              src={room.image_url}
                              alt={room.room_type || 'Kamerfoto'}
                              fill
                              className="object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-gray-100 flex items-center justify-center text-gray-400 text-xs">
                              Geen foto
                            </div>
                          )}
                        </div>

                        {/* MIDDEN: Info */}
                        <div className="flex-1 p-3 flex flex-col justify-center min-w-0">
                          <div className="font-bold text-sm truncate">{room.room_type}</div>
                          <div className="text-[10px] text-gray-500 line-clamp-2 leading-tight my-1">
                            {[room.description_1, room.description_2, room.description_3]
                              .filter(Boolean)
                              .slice(0, 2)
                              .join(' • ')}
                          </div>
                          <div className="font-bold text-sm mt-auto">
                            € {new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(price)}{' '}
                            <span className="text-[10px] font-normal text-gray-400">p.p.</span>
                          </div>
                        </div>

                        {/* RECHTS: Verticale Teller */}
                        <div className="w-12 border-l border-gray-50 flex items-center justify-center bg-gray-50/50">
                          <div className="bg-white border border-gray-200 rounded-lg flex flex-col items-center justify-center w-8 h-16 shadow-sm">
                            <button
                              onClick={() => updateRoom(roomTypeCountId, 1)}
                              className="h-1/3 w-full flex items-center justify-center text-gray-600 hover:bg-gray-50 rounded-t-lg transition-colors"
                              type="button"
                            >
                              <span className="text-xs">^</span>
                            </button>
                            <div className="h-1/3 flex items-center justify-center font-bold text-xs text-gray-900">
                              {currentCount}
                            </div>
                            <button
                              onClick={() => updateRoom(roomTypeCountId, -1)}
                              className="h-1/3 w-full flex items-center justify-center text-gray-600 hover:bg-gray-50 rounded-b-lg transition-colors disabled:opacity-30"
                              type="button"
                              disabled={currentCount <= 0}
                            >
                              <span className="text-xs">v</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })}
              </div>
            </div>
          )}

          {/* Extra's Sectie */}
          {extras && extras.filter((extra: any) => extra.is_active !== false).length > 0 && (
            <div className="mb-6">
              <h2 className="font-bold text-lg mb-3 px-4 mt-6">3. Extra's</h2>
              <div className="space-y-4">
                {(() => {
                  const activeExtras = extras.filter((extra: any) => extra.is_active !== false)
                  const seen = new Map<string, { extra: any, originalIndex: number }>()
                  activeExtras.forEach((extra, index) => {
                    const identifier = extra.code || extra.id || extra.name || `unnamed-${index}`
                    if (!seen.has(identifier)) {
                      seen.set(identifier, { extra, originalIndex: index })
                    }
                  })
                  const uniqueExtras = Array.from(seen.values())

                  return uniqueExtras.map(({ extra, originalIndex }) => {
                    const extraKey = `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`
                    const currentCount = selectedExtras[extraKey] || 0
                    const price = extra.price_per_person || extra.unit_price || 0
                    const priceType = extra.price_type || 'per_person'

                    return (
                      <div
                        key={extraKey}
                        className="mx-4 mb-4 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex h-28"
                      >
                        {/* LINKS: Foto */}
                        <div className="w-24 h-full relative shrink-0">
                          {extra.image_url ? (
                            <Image
                              src={extra.image_url}
                              alt={extra.name || 'Extra foto'}
                              fill
                              className="object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-gray-100 flex items-center justify-center text-gray-400 text-xs">
                              Geen foto
                            </div>
                          )}
                        </div>

                        {/* MIDDEN: Info */}
                        <div className="flex-1 p-3 flex flex-col justify-center min-w-0">
                          <div className="font-bold text-sm truncate">{extra.name}</div>
                          <div className="text-[10px] text-gray-500 line-clamp-2 leading-tight my-1">
                            {[extra.text_field_1, extra.text_field_2, extra.text_field_3]
                              .filter(Boolean)
                              .slice(0, 2)
                              .join(' • ')}
                          </div>
                          <div className="font-bold text-sm mt-auto">
                            € {new Intl.NumberFormat('nl-NL', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(price)}{' '}
                            <span className="text-[10px] font-normal text-gray-400">
                              {priceType === 'per_booking' ? 'per boeking' : 'p.p.'}
                            </span>
                          </div>
                        </div>

                        {/* RECHTS: Verticale Teller */}
                        <div className="w-12 border-l border-gray-50 flex items-center justify-center bg-gray-50/50">
                          <div className="bg-white border border-gray-200 rounded-lg flex flex-col items-center justify-center w-8 h-16 shadow-sm">
                            <button
                              onClick={() => updateExtra(extraKey, 1)}
                              className="h-1/3 w-full flex items-center justify-center text-gray-600 hover:bg-gray-50 rounded-t-lg transition-colors"
                              type="button"
                            >
                              <span className="text-xs">^</span>
                            </button>
                            <div className="h-1/3 flex items-center justify-center font-bold text-xs text-gray-900">
                              {currentCount}
                            </div>
                            <button
                              onClick={() => updateExtra(extraKey, -1)}
                              className="h-1/3 w-full flex items-center justify-center text-gray-600 hover:bg-gray-50 rounded-b-lg transition-colors disabled:opacity-30"
                              type="button"
                              disabled={currentCount <= 0}
                            >
                              <span className="text-xs">v</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )
                  })
                })()}
              </div>
            </div>
          )}

          {/* Boekingssamenvatting */}
          <div className="mx-4 mb-24 bg-yellow-50/30 rounded-2xl p-4 border border-yellow-100">
            <h2 className="font-bold text-lg mb-4">Uw boeking</h2>
            <div className="space-y-2">
              {(() => {
                const prices = calculatePrices()
                return (
                  <>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Subtotaal</span>
                      <span className="font-semibold">{formatCurrency(prices.subTotal)}</span>
                    </div>
                    {prices.discount > 0 && (
                      <div className="flex justify-between text-sm text-green-600">
                        <span>Korting</span>
                        <span className="font-semibold">-{formatCurrency(prices.discount)}</span>
                      </div>
                    )}
                    <div className="border-t border-yellow-200 pt-2 mt-2 flex justify-between">
                      <span className="font-bold text-base">Totaal</span>
                      <span className="font-bold text-base">{formatCurrency(prices.total)}</span>
                    </div>
                  </>
                )
              })()}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'info' && (
        <div className="px-4 py-6">
          {longInfo ? (
            <div 
              className="prose prose-sm max-w-none"
              dangerouslySetInnerHTML={{ __html: longInfo }}
            />
          ) : (
            <p className="text-gray-500">Geen reisinformatie beschikbaar.</p>
          )}
        </div>
      )}

      {activeTab === 'faq' && (
        <div className="px-4 py-6">
          {faq && Array.isArray(faq) && faq.length > 0 ? (
            <div className="space-y-4">
              {faq.map((item: any, index: number) => (
                <div key={index} className="border-b border-gray-200 pb-4">
                  <h3 className="font-bold text-gray-900 mb-2">{item.vraag}</h3>
                  <p className="text-sm text-gray-600">{item.antwoord}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500">Geen veelgestelde vragen beschikbaar.</p>
          )}
        </div>
      )}

      {/* Sticky Footer */}
      {activeTab === 'booking' && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 p-4 z-50 shadow-lg">
          <button
            className="w-full bg-[#bf9b30] text-white font-bold py-3 rounded-xl hover:bg-[#a6892a] transition-colors"
            type="button"
            onClick={() => {
              // TODO: Implement booking logic
              console.log('Boeken clicked')
            }}
          >
            Boeken
          </button>
        </div>
      )}
    </div>
  )
}
