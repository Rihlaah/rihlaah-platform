'use client'

import { useState, useEffect } from 'react'
import Image from 'next/image'
import { toast } from 'sonner'
import { ErrorToast } from '@/components/ui/ErrorToast'
import PersonsSection from './PersonsSection'
import BookingSummary from './BookingSummary'
import RoomSelectionSection from './RoomSelectionSection'
import ExtrasSection from './ExtrasSection'

type Tab = 'booking' | 'info' | 'faq'

interface TabNavigationProps {
  buttonColor?: string | null
  longInfo?: string | null
  faq?: any
  textColor?: string | null
  startDate?: string | null
  endDate?: string | null
  headerBackgroundColor?: string | null
  backgroundColor?: string | null
  flights?: any[]
  accommodations?: any[]
  transport?: any[]
  activities?: any[]
  personsConfig?: any
  secondaryColor?: string | null
  tripName?: string
  durationDays?: number
  depositEnabled?: boolean
  depositPercentage?: number | null
  roomtypes?: any[]
  extras?: any[]
}

// Helper function to get array of days between start and end date
// Uses "Noon Strategy" to avoid timezone issues
function getDaysArray(startStr: string, endStr: string): Date[] {
  const arr: Date[] = []
  // Parse "2025-11-04" -> [2025, 10, 4] (maand is 0-based)
  const [sY, sM, sD] = startStr.split('-').map(Number)
  const [eY, eM, eD] = endStr.split('-').map(Number)
  
  // Maak datums aan op 12:00 uur 's middags lokaal om timezone shifts te voorkomen
  const dt = new Date(sY, sM - 1, sD, 12, 0, 0)
  const endDt = new Date(eY, eM - 1, eD, 12, 0, 0)
  
  while (dt <= endDt) {
    arr.push(new Date(dt)) // Clone date
    dt.setDate(dt.getDate() + 1)
  }
  return arr
}

// Helper function to calculate grid position for timeline items
// Uses "Noon Strategy" to avoid timezone issues
function getGridPosition(tripStartStr: string, itemDateStr: string, itemEndDateStr?: string | null) {
  if (!itemDateStr) return { colStart: 1, colSpan: 1 }

  const [tsY, tsM, tsD] = tripStartStr.split('-').map(Number)
  const startBase = new Date(tsY, tsM - 1, tsD, 12, 0, 0)

  // Item Start (split op 'T' voor het geval het een timestamp is)
  const iStartStr = itemDateStr.split('T')[0]
  const [isY, isM, isD] = iStartStr.split('-').map(Number)
  const itemStart = new Date(isY, isM - 1, isD, 12, 0, 0)

  // Verschil in dagen
  const diffTime = itemStart.getTime() - startBase.getTime()
  const startDay = Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1

  let span = 1
  if (itemEndDateStr) {
    const iEndStr = itemEndDateStr.split('T')[0]
    const [ieY, ieM, ieD] = iEndStr.split('-').map(Number)
    const itemEnd = new Date(ieY, ieM - 1, ieD, 12, 0, 0)
    
    const diffDuration = itemEnd.getTime() - itemStart.getTime()
    span = Math.round(diffDuration / (1000 * 60 * 60 * 24))
    if (span < 1) span = 1
  }

  return { colStart: Math.max(1, startDay), colSpan: span }
}

export default function TabNavigation({ buttonColor, longInfo, faq, textColor, startDate, endDate, headerBackgroundColor, backgroundColor, flights = [], accommodations = [], transport = [], activities = [], personsConfig, secondaryColor, tripName = '', durationDays = 0, depositEnabled = false, depositPercentage = null, roomtypes = [], extras = [] }: TabNavigationProps) {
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

  // Bereken totalen voor validatie
  const getTotalTravelers = () => {
    // Baby's tellen niet mee voor bedden
    return (travelers['Volwassenen'] || 0) + (travelers['Kinderen'] || 0)
  }

  // Bereken totaal aantal geselecteerde plekken (gewoon de som van alle values)
  const getTotalSelectedSpots = () => {
    return Object.values(selectedRooms).reduce((a, b) => a + b, 0)
  }

  // Validatie functie voor room changes
  const handleRoomChange = (roomId: string, delta: number) => {
    // Verlagen mag altijd
    if (delta < 0) {
      updateRoom(roomId, delta)
      return
    }

    // Bereken hoeveel plekken er NU al verdeeld zijn (gewoon de som van de values)
    const currentAssignedSpots = Object.values(selectedRooms).reduce((a, b) => a + b, 0)
    
    // Bereken totaal aantal reizigers (excl baby)
    const totalTravelers = (travelers['Volwassenen'] || 0) + (travelers['Kinderen'] || 0)

    // Check 1: Eerst personen invullen
    if (totalTravelers === 0) {
      toast.custom(() => (
        <ErrorToast message="Selecteer eerst het aantal personen waarvoor u wilt boeken." />
      ), { duration: 4000 })
      return
    }

    // Check 2: Limiet bereikt?
    // Als we er 1 bij doen, mag het totaal niet hoger zijn dan het aantal reizigers
    if (currentAssignedSpots + 1 > totalTravelers) {
      toast.custom(() => (
        <ErrorToast message="Aantal personen komt niet overeen met uw keuze. Pas eerst het aantal personen aan." />
      ), { duration: 4000 })
      return
    }

    // Update toegestaan
    updateRoom(roomId, delta)
  }

  // Helper om extra count te updaten
  const updateExtra = (code: string, delta: number) => {
    setSelectedExtras((prev) => {
      const current = prev[code] || 0
      const newValue = Math.max(0, current + delta)
      return { ...prev, [code]: newValue }
    })
  }
  const [activeTab, setActiveTab] = useState<Tab>('booking')
  
  // Calculate days array and total days
  const days = startDate && endDate ? getDaysArray(startDate, endDate) : []
  const totalDays = days.length

  // Helper om datum naar YYYY-MM-DD string te zetten (voor vergelijking)
  // Zorg dat we altijd de lokale datum string terugkrijgen (niet UTC)
  const toYMD = (d: string | Date): string => {
    let date: Date
    if (typeof d === 'string') {
      // Als het een string is, parse het handmatig om tijdzone issues te voorkomen
      const [y, m, dayNum] = d.split('T')[0].split('-').map(Number)
      date = new Date(y, m - 1, dayNum, 12, 0, 0)
    } else {
      date = d
    }
    // Gebruik lokale datum componenten in plaats van UTC
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  // Determine important dates - nieuwe regels
  const importantDates = new Set<string>()

  // REGEL 1: Trip Startdatum (Altijd tonen)
  if (startDate) {
    importantDates.add(toYMD(startDate))
  }

  // REGEL 2: Trip Einddatum (Altijd tonen)
  if (endDate) {
    importantDates.add(toYMD(endDate))
  }

  // REGEL 3: Accommodaties (ALLEEN Check-in, NIET Check-uit)
  accommodations?.forEach((acc: any) => {
    if (acc.check_in_date) importantDates.add(toYMD(acc.check_in_date))
    // check_out_date verwijderd om de tijdlijn schoner te houden
  })

  // REGEL 4: Activiteiten
  activities?.forEach((act: any) => {
    if (act.datum) importantDates.add(toYMD(act.datum))
  })

  // REGEL 5: Transport (ALLEEN de gefilterde Hotel-naar-Hotel transfers!)
  transport?.filter((t: any) => t.route_name && t.route_name.startsWith('Hotel') && t.route_name.includes(' > Hotel')).forEach((t: any) => {
    if (t.transport_date) importantDates.add(toYMD(t.transport_date))
  })

  // Generate dynamic grid template columns
  const gridTemplateCols = days.map(day => {
    const isImportant = importantDates.has(toYMD(day))
    return isImportant ? 'minmax(80px, 1fr)' : '30px' // 80px min voor leesbaarheid datum
  }).join(' ')

  return (
    <>
      {/* TAB NAVIGATIE */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-16 mb-8">
        {/* AANGEPAST: gap-32 zorgt voor veel ruimte tussen de items */}
        <nav className="-mb-px flex gap-32 border-b border-gray-200" aria-label="Tabs">
          {/* Tab 1: Prijzen en boeken */}
          <button
            onClick={() => setActiveTab('booking')}
            className={`
              whitespace-nowrap py-4 px-1 border-b-4 font-medium transition-colors
              ${activeTab === 'booking' 
                ? 'text-gray-900 font-bold' 
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}
            `}
            style={{
              fontSize: '20px',
              ...(activeTab === 'booking' ? { borderColor: buttonColor || '#000' } : { borderColor: 'transparent' })
            }}
          >
            Prijzen en boeken
          </button>

          {/* Tab 2: Reisinformatie */}
          <button
            onClick={() => setActiveTab('info')}
            className={`
              whitespace-nowrap py-4 px-1 border-b-4 font-medium transition-colors
              ${activeTab === 'info' 
                ? 'text-gray-900 font-bold' 
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}
            `}
            style={{
              fontSize: '20px',
              ...(activeTab === 'info' ? { borderColor: buttonColor || '#000' } : { borderColor: 'transparent' })
            }}
          >
            Reisinformatie
          </button>

          {/* Tab 3: Veelgestelde vragen */}
          <button
            onClick={() => setActiveTab('faq')}
            className={`
              whitespace-nowrap py-4 px-1 border-b-4 font-medium transition-colors
              ${activeTab === 'faq' 
                ? 'text-gray-900 font-bold' 
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}
            `}
            style={{
              fontSize: '20px',
              ...(activeTab === 'faq' ? { borderColor: buttonColor || '#000' } : { borderColor: 'transparent' })
            }}
          >
            Veelgestelde vragen
          </button>
        </nav>
      </div>

      {/* WISSELENDE CONTENT */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* CONTENT: PRIJZEN EN BOEKEN */}
        {activeTab === 'booking' && (
          <div className="space-y-12">
            {/* CONTAINER: ZO ZIET UW REIS ERUIT */}
            <div className="w-full bg-white rounded-[32px] shadow-2xl p-8 md:p-10 mb-12">
              
              {/* Header Sectie */}
              <div className="mb-8">
                <h2 
                  className="text-2xl font-bold mb-1"
                  style={{ color: textColor || '#1f2937' }}
                >
                  Zo ziet uw reis eruit
                </h2>
                <p className="text-sm text-gray-500 font-medium">
                  {startDate && endDate ? (
                    <>
                      {new Date(startDate).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })} t/m {new Date(endDate).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}
                    </>
                  ) : (
                    'Datum niet beschikbaar'
                  )}
                </p>
              </div>

              {/* Grid Container */}
              {totalDays > 0 ? (
                <div className="w-full">
                  <div 
                    className="grid w-full"
                    style={{ 
                      gridTemplateColumns: gridTemplateCols,
                      gridTemplateRows: '40px repeat(4, 80px)',
                      borderLeft: `1px solid ${headerBackgroundColor || '#000000'}`,
                    }}
                  >
                    {/* ACHTERGROND KOLOMMEN (Datum Headers) */}
                    {days.map((day, index) => {
                      const isLast = index === days.length - 1
                      const dateStr = toYMD(day)
                      const isImportant = importantDates.has(dateStr)
                      const dayStr = day.toLocaleDateString('nl-NL', { day: '2-digit', month: 'short' }).toLowerCase()
                      
                      return (
                        <div
                          key={index}
                          className="flex flex-col items-center pt-2 relative h-full"
                          style={{ 
                            backgroundColor: backgroundColor || '#f3f4f6',
                            gridRow: '1 / span 5',
                            gridColumn: index + 1,
                            borderRight: isLast ? 'none' : `1px solid ${headerBackgroundColor || '#000000'}`,
                          }}
                        >
                          {/* Datum Label: alleen tonen als belangrijk */}
                          {isImportant && (
                            <span className="text-sm font-semibold opacity-70 mb-2 whitespace-nowrap">
                              {dayStr}
                            </span>
                          )}
                        </div>
                      )
                    })}

                    {/* ------------------------------------------------------------------ */}
                    {/* RIJ 2: VLUCHTEN */}
                    {/* ------------------------------------------------------------------ */}
                    {flights?.filter((f: any) => f.flight_type === 'heen' || f.flight_type === 'heenreis').map((flight: any, i: number) => {
                      // Heenvlucht is altijd op de startdatum van de trip
                      const pos = startDate ? getGridPosition(startDate, startDate) : { colStart: 1, colSpan: 1 }
                      return (
                        <div 
                          key={`flight-heen-${i}`}
                          className="relative z-10 mx-2 my-1 px-3 py-2 rounded-lg shadow-sm flex items-center gap-2 overflow-hidden transition-all hover:scale-[1.02] cursor-default text-white text-sm font-bold leading-tight"
                          style={{ 
                            gridColumn: `${pos.colStart} / span 1`, 
                            gridRow: '2',
                            backgroundColor: buttonColor || '#000'
                          }}
                        >
                          {/* Plane Icon */}
                          <Image 
                            src="/heenvlucht.png" 
                            alt="Vlucht" 
                            width={16} 
                            height={16} 
                            className="w-4 h-4 shrink-0 brightness-0 invert" 
                          />
                          <span>Heenvlucht</span>
                        </div>
                      )
                    })}

                    {flights?.filter((f: any) => f.flight_type === 'terug' || f.flight_type === 'terugreis').map((flight: any, i: number) => {
                      // Terugvlucht is altijd op de einddatum van de trip
                      const pos = startDate && endDate ? getGridPosition(startDate, endDate) : { colStart: 1, colSpan: 1 }
                      return (
                        <div 
                          key={`flight-terug-${i}`}
                          className="relative z-10 mx-2 my-1 px-3 py-2 rounded-lg shadow-sm flex items-center gap-2 overflow-hidden transition-all hover:scale-[1.02] cursor-default text-white text-sm font-bold leading-tight"
                          style={{ 
                            gridColumn: `${pos.colStart} / span 1`, 
                            gridRow: '2',
                            backgroundColor: buttonColor || '#000'
                          }}
                        >
                          {/* Plane Icon */}
                          <Image 
                            src="/terugvlucht.png" 
                            alt="Vlucht" 
                            width={16} 
                            height={16} 
                            className="w-4 h-4 shrink-0 brightness-0 invert" 
                          />
                          <span>Terugvlucht</span>
                        </div>
                      )
                    })}

                    {/* ------------------------------------------------------------------ */}
                    {/* RIJ 3: VERBLIJF (ACCOMMODATIES) */}
                    {/* ------------------------------------------------------------------ */}
                    {accommodations?.map((acc: any, i: number) => {
                      if (!acc.check_in_date) return null
                      const pos = startDate ? getGridPosition(startDate, acc.check_in_date, acc.check_out_date) : { colStart: 1, colSpan: 1 }
                      
                      // Bereken nachten
                      const start = new Date(acc.check_in_date)
                      const end = new Date(acc.check_out_date)
                      const nights = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
                      
                      return (
                        <div 
                          key={`stay-${i}`}
                          className="relative z-10 mx-2 my-1 px-3 py-2 rounded-lg shadow-sm flex items-start gap-2 overflow-hidden transition-all hover:scale-[1.02] cursor-default text-white text-sm leading-tight"
                          style={{ 
                            gridColumn: `${pos.colStart} / span ${pos.colSpan}`, 
                            gridRow: '3',
                            backgroundColor: buttonColor || '#000'
                          }}
                        >
                          {/* Icoon iets omlaag voor alignment met multiline text */}
                          <div className="mt-0.5 shrink-0">
                            <Image 
                              src="/verblijf.png" 
                              alt="Verblijf" 
                              width={16} 
                              height={16} 
                              className="w-4 h-4 brightness-0 invert" 
                            />
                          </div>
                          
                          <div className="flex flex-col">
                            <span className="font-bold">Verblijf in {acc.hotel_name}</span>
                            <span className="font-medium opacity-90">{nights} nachten</span>
                          </div>
                        </div>
                      )
                    })}

                    {/* ------------------------------------------------------------------ */}
                    {/* RIJ 4: TRANSPORT (ALLEEN HOTEL > HOTEL) */}
                    {/* ------------------------------------------------------------------ */}
                    {transport?.filter((t: any) => t.route_name && t.route_name.startsWith('Hotel') && t.route_name.includes(' > Hotel')).map((trans: any, i: number) => {
                      if (!trans.transport_date) return null
                      const pos = startDate ? getGridPosition(startDate, trans.transport_date) : { colStart: 1, colSpan: 1 }
                      
                      // 1. Datum strings normaliseren (eerste 10 karakters: YYYY-MM-DD)
                      const transDateStr = String(trans.transport_date).substring(0, 10)

                      // 2. Zoek Origin (Hotel waar check-out == transport datum)
                      const originAcc = accommodations?.find((acc: any) => {
                        if (!acc.check_out_date) return false
                        return String(acc.check_out_date).substring(0, 10) === transDateStr
                      })
                      
                      // 3. Zoek Destination (Hotel waar check-in == transport datum)
                      const destAcc = accommodations?.find((acc: any) => {
                        if (!acc.check_in_date) return false
                        return String(acc.check_in_date).substring(0, 10) === transDateStr
                      })

                      // 4. Bepaal namen (Prioriteit: City uit DB -> "Stad onbekend" (debug) -> Hotelnaam -> Fallback parsing)
                      // We gebruiken 'trim()' om zeker te zijn dat leestekens geen issues geven
                      const fromCity = (originAcc?.city && originAcc.city.trim() !== '') 
                        ? originAcc.city 
                        : (originAcc?.hotel_name ? "Stad onbekend" : null)
                      const toCity = (destAcc?.city && destAcc.city.trim() !== '') 
                        ? destAcc.city 
                        : (destAcc?.hotel_name ? "Stad onbekend" : null)

                      let routeLabel = ""
                      
                      if (fromCity && toCity) {
                        // Happy flow: We hebben beide accommodaties gevonden
                        routeLabel = `Reis van ${fromCity} naar ${toCity}`
                      } else {
                        // Fallback: Als match mislukt, probeer de route_name te parsen
                        const parts = trans.route_name.replace(/Hotel\s+/g, '').split('>')
                        const rawFrom = parts[0]?.trim() || "Start"
                        const rawTo = parts[1]?.trim() || "Eind"
                        routeLabel = `Reis van ${fromCity || rawFrom} naar ${toCity || rawTo}`
                      }
                      
                      return (
                        <div 
                          key={`trans-${i}`}
                          className="relative z-10 mx-2 my-1 px-3 py-2 rounded-lg shadow-sm flex items-center gap-2 overflow-hidden transition-all hover:scale-[1.02] cursor-default text-white text-sm font-bold leading-tight"
                          style={{ 
                            gridColumn: `${pos.colStart} / span 1`, 
                            gridRow: '4',
                            backgroundColor: buttonColor || '#000'
                          }}
                        >
                          {/* Transport Icon */}
                          <Image 
                            src={trans.transport_type && trans.transport_type.toLowerCase() === 'trein' ? '/trein.png' : '/bus.png'} 
                            alt="Transport" 
                            width={16} 
                            height={16} 
                            className="w-4 h-4 shrink-0 brightness-0 invert" 
                          />
                          <span>{routeLabel}</span>
                        </div>
                      )
                    })}

                    {/* ------------------------------------------------------------------ */}
                    {/* RIJ 5: UMRAH ACTIVITEIT */}
                    {/* ------------------------------------------------------------------ */}
                    {activities?.filter((a: any) => a.naam && a.naam.toLowerCase().includes('umrah')).map((act: any, i: number) => {
                      if (!act.datum) return null
                      const pos = startDate ? getGridPosition(startDate, act.datum) : { colStart: 1, colSpan: 1 }
                      return (
                        <div 
                          key={`act-${i}`}
                          className="relative z-10 mx-2 my-1 px-3 py-2 rounded-lg shadow-sm flex items-center gap-2 overflow-hidden transition-all hover:scale-[1.02] cursor-default text-white text-sm font-bold leading-tight"
                          style={{ 
                            gridColumn: `${pos.colStart} / span 1`, 
                            gridRow: '5',
                            backgroundColor: buttonColor || '#000'
                          }}
                        >
                          {/* Umrah Icon */}
                          <Image 
                            src="/umrah.png" 
                            alt="Umrah" 
                            width={16} 
                            height={16} 
                            className="w-4 h-4 shrink-0 brightness-0 invert" 
                          />
                          <span>Verrichten van de Umrah</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <div className="w-full h-64 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200 flex items-center justify-center">
                  <span className="text-gray-400 font-medium">Geen datum beschikbaar</span>
                </div>
              )}

            </div>

            {/* Grid Layout voor Personen/Kamers/Extra's en Sidebar */}
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 items-start w-full mb-24">
                {/* LINKER KOLOM (60% - col-span-3) */}
                <div className="lg:col-span-3 space-y-12">
                  {/* 1. Aantal personen component */}
                  <PersonsSection 
                    personsConfig={personsConfig}
                    textColor={textColor}
                    secondaryColor={secondaryColor}
                    backgroundColor={backgroundColor}
                    travelers={travelers}
                    updateTraveler={updateTraveler}
                  />
                  
                  {/* 2. Kamerkeuze component */}
                  <RoomSelectionSection 
                    roomtypes={roomtypes}
                    textColor={textColor}
                    secondaryColor={secondaryColor}
                    backgroundColor={backgroundColor}
                    buttonColor={buttonColor}
                    selectedRooms={selectedRooms}
                    updateRoom={handleRoomChange}
                  />
                  
                  {/* 3. Extra's component */}
                  <ExtrasSection 
                    extras={extras}
                    textColor={textColor}
                    secondaryColor={secondaryColor}
                    backgroundColor={backgroundColor}
                    buttonColor={buttonColor}
                    selectedExtras={selectedExtras}
                    updateExtra={updateExtra}
                  />
                </div>

                {/* RECHTER KOLOM (40% - col-span-2) */}
                <div className="lg:col-span-2">
                  <BookingSummary
                    tripName={tripName}
                    startDate={startDate}
                    endDate={endDate}
                    durationDays={durationDays}
                    personsConfig={personsConfig}
                    travelers={travelers}
                    roomtypes={roomtypes}
                    selectedRooms={selectedRooms}
                    extras={extras}
                    selectedExtras={selectedExtras}
                    backgroundColor={backgroundColor}
                    buttonColor={buttonColor}
                    textColor={textColor}
                    depositEnabled={depositEnabled}
                    depositPercentage={depositPercentage}
                    totalTravelers={getTotalTravelers()}
                    totalSelectedSpots={getTotalSelectedSpots()}
                  />
                </div>
            </div>
          </div>
        )}

        {/* CONTENT: REISINFORMATIE */}
        {activeTab === 'info' && (
          <div>
            <h2 className="text-2xl font-bold mb-4">Reisinformatie</h2>
            <div className="prose max-w-none text-gray-600" style={{ fontSize: '20px' }}>
              {/* Render HTML content from longInfo if available */}
              {longInfo ? (
                <div 
                  dangerouslySetInnerHTML={{ __html: longInfo }}
                  style={{ fontSize: '20px' }}
                  className="[&_*]:text-[20px]"
                />
              ) : (
                <p>Geen extra informatie beschikbaar.</p>
              )}
            </div>
          </div>
        )}

        {/* CONTENT: FAQ */}
        {activeTab === 'faq' && (
          <div>
            <h2 className="text-2xl font-bold mb-4">Veelgestelde vragen</h2>
            {/* Placeholder voor FAQ lijst */}
            {faq && Array.isArray(faq) && faq.length > 0 ? (
              <div className="space-y-6" style={{ fontSize: '20px' }}>
                {faq.map((item: any, index: number) => (
                  <div key={index} className="border-b border-gray-200 pb-4">
                    <h3 className="font-semibold mb-2" style={{ fontSize: '20px' }}>{item.question || `Vraag ${index + 1}`}</h3>
                    <p className="text-gray-600">{item.answer || 'Geen antwoord beschikbaar.'}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ fontSize: '20px' }}>Geen veelgestelde vragen beschikbaar.</p>
            )}
          </div>
        )}

      </div>
    </>
  )
}
