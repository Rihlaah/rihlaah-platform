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
  headerBackgroundColor?: string | null
  depositEnabled: boolean
  depositPercentage: number | null
  totalTravelers: number
  totalSelectedSpots: number
  bookingStep: 1 | 2
  setBookingStep: (step: 1 | 2) => void
  paymentRegulation: 'full' | 'deposit'
  setPaymentRegulation: (method: 'full' | 'deposit') => void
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
  headerBackgroundColor,
  depositEnabled,
  depositPercentage,
  totalTravelers,
  totalSelectedSpots,
  bookingStep,
  setBookingStep,
  paymentRegulation,
  setPaymentRegulation
}: BookingSummaryProps) {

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

  // Format amount with 2 decimals
  const formatAmount = (amount: number): string => {
    return new Intl.NumberFormat('nl-NL', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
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

  // Bereken aanbetaling als deposit is geselecteerd
  const depositAmount = depositEnabled && depositPercentage && paymentRegulation === 'deposit'
    ? total * (depositPercentage / 100)
    : 0

  return (
    <div className={`w-full flex flex-col ${bookingStep === 1 ? '' : 'h-full min-h-0'}`}>
      {bookingStep === 1 ? (
        <>
          {/* Header (Buiten de kaart, net als andere secties) */}
          <h2 
            className="text-2xl font-bold mb-6"
            style={{ color: textColor || '#000' }}
          >
            &nbsp;&nbsp;&nbsp;Boekingssamenvatting
          </h2>

          {/* Ticket Card */}
          <div 
            className="bg-white rounded-[32px] shadow-sm border border-gray-100/50 p-8 w-full"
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
              <span className="font-medium" style={{ color: textColor || '#000' }}>€ {formatAmount(subTotal)}</span>
            </div>
            <div className="flex justify-between text-lg">
              <span className="text-gray-700">Korting</span>
              <span className="font-medium" style={{ color: textColor || '#000' }}>- € {formatAmount(discount)}</span>
            </div>
            <div className="border-t border-gray-300 pt-3 mt-3">
              <div className="flex justify-between">
                <span className="font-bold text-lg" style={{ color: textColor || '#000' }}>Totaal</span>
                <span className="font-bold text-lg" style={{ color: textColor || '#000' }}>€ {formatAmount(total)}</span>
              </div>
            </div>
          </div>

          {/* Betaalopties - Alleen tonen als er een keuze is (aanbetaling geactiveerd) */}
          {depositEnabled && depositPercentage && (
            <div className="mt-6 space-y-3">
              <label className="flex items-center cursor-pointer">
                <input
                  type="radio"
                  name="paymentMethod"
                  value="deposit"
                  checked={paymentRegulation === 'deposit'}
                  onChange={() => setPaymentRegulation('deposit')}
                  className="sr-only"
                />
                <div className={`w-5 h-5 rounded-full border-2 mr-3 flex items-center justify-center ${
                  paymentRegulation === 'deposit' 
                    ? 'border-gray-600' 
                    : 'border-gray-300'
                }`}>
                  {paymentRegulation === 'deposit' && (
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
              <label className="flex items-center cursor-pointer">
                <input
                  type="radio"
                  name="paymentMethod"
                  value="full"
                  checked={paymentRegulation === 'full'}
                  onChange={() => setPaymentRegulation('full')}
                  className="sr-only"
                />
                <div className={`w-5 h-5 rounded-full border-2 mr-3 flex items-center justify-center ${
                  paymentRegulation === 'full' 
                    ? 'border-gray-600' 
                    : 'border-gray-300'
                }`}>
                  {paymentRegulation === 'full' && (
                    <div 
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: buttonColor || '#000' }}
                    />
                  )}
                </div>
                <span className="text-lg text-gray-700">Volledig betalen</span>
              </label>
            </div>
          )}
        </div>

        {/* Boeken Button */}
        <button
          className={`w-full py-4 rounded-xl text-white font-bold text-xl mt-6 transition-transform active:scale-[0.98] ${
            bookingStep === 1 && (totalTravelers === 0 || totalSelectedSpots !== totalTravelers) ? 'opacity-50 cursor-not-allowed' : ''
          }`}
          style={{ backgroundColor: buttonColor || '#000' }}
          disabled={bookingStep === 1 && (totalTravelers === 0 || totalSelectedSpots !== totalTravelers)}
          onClick={() => {
            if (bookingStep === 1) {
              // Valideer voordat we naar stap 2 gaan
              if (totalTravelers === 0 || totalSelectedSpots !== totalTravelers) {
                return // Button is disabled, maar voor de zekerheid
              }
              setBookingStep(2)
              window.scrollTo({ top: 0, behavior: 'smooth' })
            } else {
              // Stap 2: Definitief boeken (logica komt later)
              console.log('Definitief boeken...')
            }
          }}
        >
          {bookingStep === 1 ? 'Verder naar gegevens' : 'Definitief boeken'}
        </button>
        </div>
          </div>
        </>
        ) : (
          /* STAP 2: Nieuwe Layout */
          <div className="bg-white rounded-[32px] shadow-sm border border-gray-100/50 p-8 h-full flex flex-col min-h-0">
            {/* HEADER */}
            <h2 className="text-3xl font-bold mb-4" style={{ color: textColor || '#000' }}>
              Uw boeking
            </h2>

            {/* TRIP INFO */}
            <div className="text-left mb-8">
              <div className="text-xl font-medium" style={{ color: textColor || '#000' }}>
                {tripName}
              </div>
              <div className="text-gray-600 mt-1">
                {startDate && endDate ? (
                  <>
                    {new Date(startDate).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })} t/m {new Date(endDate).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </>
                ) : (
                  'Datum niet beschikbaar'
                )}
              </div>
              <div className="text-gray-600">
                ({durationDays} dagen)
              </div>
            </div>

            {/* BOEKINGSOVERZICHT */}
            <h3 className="text-xl font-bold mt-8 mb-4" style={{ color: textColor || '#000' }}>
              Boekingsoverzicht
            </h3>

            <div className="space-y-6">
              {/* 1. Reizigers */}
              <div>
                <div className="font-bold text-lg mb-1" style={{ color: textColor || '#000' }}>Aantal reizigers</div>
                {personsList.map((person: any) => {
                  const count = travelers[person.name] || 0
                  if (count === 0) return null
                  return (
                    <div key={person.name} className="flex items-center pl-0 text-gray-700">
                      <span className="flex-[2]">{person.name}:</span>
                      <span className="w-16 text-center">{count}</span>
                    </div>
                  )
                })}
              </div>

              {/* 2. Kamers */}
              <div>
                <div className="font-bold text-lg mb-1" style={{ color: textColor || '#000' }}>Kamerkeuze</div>
                {roomtypes.map((room) => {
                  const quantity = selectedRooms[room.id] || 0
                  if (quantity === 0) return null
                  return (
                    <div key={room.id} className="flex items-center pl-0 text-gray-700">
                      <span className="flex-[2]">{room.room_type}:</span>
                      <span className="w-16 text-center">{quantity}</span>
                    </div>
                  )
                })}
              </div>

              {/* 3. Extra's */}
              {(() => {
                const activeExtras = extras.filter(extra => extra.is_active !== false)
                const seen = new Map<string, { extra: any, originalIndex: number }>()
                activeExtras.forEach((extra, index) => {
                  const identifier = extra.code || extra.id || extra.name || `unnamed-${index}`
                  if (!seen.has(identifier)) {
                    seen.set(identifier, { extra, originalIndex: index })
                  }
                })
                const uniqueExtras = Array.from(seen.values())
                const extrasWithQuantity = uniqueExtras.filter(({ extra, originalIndex }) => {
                  const extraKey = `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`
                  return (selectedExtras[extraKey] || 0) > 0
                })
                
                if (extrasWithQuantity.length === 0) return null
                
                return (
                  <div>
                    <div className="font-bold text-lg mb-1" style={{ color: textColor || '#000' }}>Extra's</div>
                    {uniqueExtras.map(({ extra, originalIndex }) => {
                      const extraKey = `extra-${originalIndex}-${extra.code || extra.id || extra.name || 'unnamed'}`
                      const quantity = selectedExtras[extraKey] || 0
                      if (quantity === 0) return null
                      return (
                        <div key={extraKey} className="flex items-center pl-0 text-gray-700">
                          <span className="flex-[2]">{extra.name}:</span>
                          <span className="w-16 text-center">{quantity}</span>
                        </div>
                      )
                    })}
                  </div>
                )
              })()}
            </div>

            {/* BETAALOVERZICHT (Beige Blok) */}
            <div 
              className="rounded-xl p-6 mt-8"
              style={{ backgroundColor: headerBackgroundColor || '#F9F4E8' }}
            >
              <h4 className="font-bold text-xl mb-4" style={{ color: textColor || '#000' }}>Betaaloverzicht</h4>
              
              {/* Tabel Headers */}
              <div className="flex font-bold mb-3 pb-2 border-b border-gray-300 text-base">
                <div className="flex-[2] text-left">Product</div>
                <div className="w-16 text-center">Aantal</div>
                <div className="w-20 text-right">Subtotaal</div>
              </div>

              {/* Tabel Rijen */}
              <div className="space-y-2">
                {/* Rijen voor kamers - Greedy Allocation voor Volwassenen/Kinderen + Baby's */}
                {(() => {
                  // Get person type names from config or use defaults
                  const personsList = getPersonsList()
                  const adultsName = personsList.find(p => p.name.toLowerCase().includes('volwassen'))?.name || 'Volwassenen'
                  const childrenName = personsList.find(p => p.name.toLowerCase().includes('kind'))?.name || 'Kinderen'
                  const babiesName = personsList.find(p => p.name.toLowerCase().includes('baby'))?.name || "Baby's"
                  
                  // Get counts from travelers
                  const totalAdults = travelers[adultsName] || 0
                  const totalChildren = travelers[childrenName] || 0
                  const totalBabies = travelers[babiesName] || 0
                  
                  // Track remaining persons to allocate
                  let remainingAdults = totalAdults
                  let remainingChildren = totalChildren
                  
                  // Generate invoice lines for each room type
                  const invoiceLines: Array<{
                    label: string
                    quantity: number
                    price: number
                    roomType: string
                  }> = []
                  
                  // Iterate through selected rooms
                  roomtypes.forEach((room) => {
                    const roomQuantity = selectedRooms[room.id] || 0
                    if (roomQuantity === 0) return
                    
                    const roomPricePerPerson = room.price_per_person || 0
                    const roomTypeLabel = room.room_type || 'Kamer'
                    
                    // Extract occupancy from room_type name (e.g., "3-persoons" -> 3)
                    // Or use roomQuantity as fallback if not parseable
                    const occupancyMatch = roomTypeLabel.match(/(\d+)[- ]persoons?/i)
                    const occupancy = occupancyMatch ? parseInt(occupancyMatch[1]) : roomQuantity
                    
                    // roomQuantity is the total number of persons for this room type
                    // We need to allocate these persons across rooms using greedy allocation
                    let personsToAllocate = roomQuantity
                    
                    // Allocate persons across rooms using greedy allocation
                    while (personsToAllocate > 0) {
                      const personsInThisRoom = Math.min(occupancy, personsToAllocate)
                      
                      // Determine how many adults go in this room
                      const countAdults = Math.min(remainingAdults, personsInThisRoom)
                      // Determine how many children go in this room (remaining space after adults)
                      const availableSpace = personsInThisRoom - countAdults
                      const countChildren = Math.min(remainingChildren, availableSpace)
                      
                      // Update remaining counts
                      remainingAdults -= countAdults
                      remainingChildren -= countChildren
                      personsToAllocate -= (countAdults + countChildren)
                      
                      // Generate invoice lines (only if we have persons to allocate)
                      if (countAdults > 0) {
                        // Convert "Volwassenen" to "Volwassene" (remove "en", add "e")
                        const adultLabel = adultsName === 'Volwassenen' ? 'Volwassene' : 
                                         (adultsName.endsWith('en') ? adultsName.slice(0, -2) + 'e' : adultsName)
                        const label = `${adultLabel} - ${roomTypeLabel}`
                        // Check if we already have a line for this room type and person type
                        const existingLine = invoiceLines.find(
                          line => line.label === label && line.roomType === roomTypeLabel
                        )
                        if (existingLine) {
                          existingLine.quantity += countAdults
                        } else {
                          invoiceLines.push({
                            label: label,
                            quantity: countAdults,
                            price: roomPricePerPerson,
                            roomType: roomTypeLabel
                          })
                        }
                      }
                      if (countChildren > 0) {
                        // Convert "Kinderen" to "Kind" (remove "eren")
                        const childLabel = childrenName === 'Kinderen' ? 'Kind' : 
                                        (childrenName.endsWith('eren') ? childrenName.slice(0, -4) : 
                                         (childrenName.endsWith('en') ? childrenName.slice(0, -2) : childrenName))
                        const label = `${childLabel} - ${roomTypeLabel}`
                        // Check if we already have a line for this room type and person type
                        const existingLine = invoiceLines.find(
                          line => line.label === label && line.roomType === roomTypeLabel
                        )
                        if (existingLine) {
                          existingLine.quantity += countChildren
                        } else {
                          invoiceLines.push({
                            label: label,
                            quantity: countChildren,
                            price: roomPricePerPerson,
                            roomType: roomTypeLabel
                          })
                        }
                      }
                    }
                  })
                  
                  // Add baby line if there are babies (they don't take up room spots, price is €0)
                  if (totalBabies > 0) {
                    invoiceLines.push({
                      label: 'Baby (op kamer bij ouders)',
                      quantity: totalBabies,
                      price: 0,
                      roomType: 'baby'
                    })
                  }
                  
                  // Render invoice lines
                  return invoiceLines.map((line, index) => {
                    const totalPrice = line.quantity * line.price
                    return (
                      <div key={`invoice-line-${index}`} className="flex items-center py-2 border-b border-gray-200">
                        <div className="flex-[2] text-base text-gray-700">{line.label}</div>
                        <div className="w-16 text-center text-base text-gray-700">{line.quantity}</div>
                        <div className="w-20 text-right text-base text-gray-700">€ {formatAmount(totalPrice)}</div>
                      </div>
                    )
                  })
                })()}

                {/* Rijen voor extra's */}
                {(() => {
                  const activeExtras = extras.filter(extra => extra.is_active !== false)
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
                    const quantity = selectedExtras[extraKey] || 0
                    if (quantity === 0) return null
                    
                    const price = extra.price_per_person || extra.unit_price || 0
                    const priceType = extra.price_type || 'per_person'
                    const extraTotal = priceType === 'per_booking' ? price : (price * quantity)
                    
                    return (
                      <div key={extraKey} className="flex items-center py-2 border-b border-gray-200">
                        <div className="flex-[2] text-base text-gray-700">Extra - {extra.name}</div>
                        <div className="w-16 text-center text-base text-gray-700">{quantity}</div>
                        <div className="w-20 text-right text-base text-gray-700">€ {formatAmount(extraTotal)}</div>
                      </div>
                    )
                  })
                })()}
              </div>

              {/* Divider */}
              <div className="border-b border-gray-300 my-4"></div>

              {/* Totaal */}
              <div className="flex justify-between">
                <span className="font-bold" style={{ color: textColor || '#000' }}>Totaal</span>
                <span className="font-bold" style={{ color: textColor || '#000' }}>€ {formatAmount(total)}</span>
              </div>

              {/* Aanbetaling (alleen als deposit is geselecteerd) */}
              {depositEnabled && depositPercentage && paymentRegulation === 'deposit' && (
                <>
                  <div className="flex justify-between mt-2">
                    <span className="text-gray-700">Aanbetaling ({depositPercentage}%)</span>
                    <span className="text-gray-700">€ {formatAmount(depositAmount)}</span>
                  </div>
                  
                  {/* Divider */}
                  <div className="border-b border-gray-300 my-4"></div>
                  
                  {/* Nu te betalen */}
                  <div className="flex justify-between">
                    <span className="font-bold" style={{ color: textColor || '#000' }}>Nu te betalen:</span>
                    <span className="font-bold" style={{ color: textColor || '#000' }}>€ {formatAmount(depositAmount)}</span>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
    </div>
  )
}

