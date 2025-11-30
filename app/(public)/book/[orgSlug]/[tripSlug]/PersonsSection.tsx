'use client'

import { useState, useEffect } from 'react'

interface PersonsSectionProps {
  personsConfig: any
  textColor?: string | null
  secondaryColor?: string | null
  backgroundColor?: string | null
}

export default function PersonsSection({ personsConfig, textColor, secondaryColor, backgroundColor }: PersonsSectionProps) {
  const [travelers, setTravelers] = useState<Record<string, number>>({})

  // Parse personsConfig and create default list if needed
  const getPersonsList = () => {
    if (!personsConfig) {
      // Fallback: Standaard Volwassenen, Kinderen, Baby's
      return [
        { name: 'Volwassenen', description: 'Vanaf 12 jaar', active: true, sortOrder: 1 },
        { name: 'Kinderen', description: '2 t/m 11 jaar', active: true, sortOrder: 2 },
        { name: "Baby's", description: '0 t/m 1 jaar', active: true, sortOrder: 3 }
      ]
    }

    // Parse if string, otherwise use as-is
    let parsed: any = personsConfig
    if (typeof personsConfig === 'string') {
      try {
        parsed = JSON.parse(personsConfig)
      } catch (e) {
        console.error('Error parsing personsConfig:', e)
        return []
      }
    }

    // Filter op active: true en sorteer op sortOrder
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

  // Initialize travelers state with 0 for each person type
  useEffect(() => {
    const initial: Record<string, number> = {}
    personsList.forEach((person: any) => {
      initial[person.name] = 0
    })
    setTravelers(initial)
  }, [personsConfig])

  // Update traveler count
  const updateTraveler = (name: string, delta: number) => {
    setTravelers((prev) => {
      const current = prev[name] || 0
      const newValue = Math.max(0, current + delta)
      return { ...prev, [name]: newValue }
    })
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-12">
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        <div className="lg:col-span-3">
          {/* Header */}
          <h2 
            className="text-2xl font-bold mb-6"
            style={{ color: textColor || '#000' }}
          >
            1. Aantal personen
          </h2>

          {/* Lijst */}
          <div className="flex flex-col gap-4">
            {personsList.map((person: any, index: number) => {
              // Zoek huidige waarde in state (match op naam)
              const currentValue = travelers[person.name] || 0

              return (
                <div 
                  key={index}
                  className="rounded-2xl p-6 flex justify-between items-center shadow-sm border border-gray-100/50"
                  style={{ backgroundColor: secondaryColor || '#fff' }}
                >
                  {/* LINKS: Tekst */}
                  <div>
                    <div 
                      className="font-bold text-lg"
                      style={{ color: textColor || '#000' }}
                    >
                      {person.name}
                    </div>
                    {person.description && (
                      <div 
                        className="text-sm opacity-70 mt-1"
                        style={{ color: textColor || '#000' }}
                      >
                        {person.description}
                      </div>
                    )}
                  </div>

                  {/* RECHTS: Counter (Custom Style) */}
                  <div 
                    className="rounded-xl px-5 py-2 flex items-center gap-4 select-none"
                    style={{ backgroundColor: backgroundColor || '#f3f4f6' }}
                  >
                    {/* Het Getal */}
                    <span 
                      className="text-xl font-bold min-w-[20px] text-center"
                      style={{ color: textColor || '#000' }}
                    >
                      {currentValue}
                    </span>

                    {/* De Pijltjes (Stacked) */}
                    <div className="flex flex-col gap-1">
                      {/* Omhoog */}
                      <button 
                        onClick={() => updateTraveler(person.name, 1)}
                        className="hover:opacity-70 active:scale-95 transition-transform"
                        type="button"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ color: textColor || '#000' }}>
                          <path d="m18 15-6-6-6 6"/>
                        </svg>
                      </button>
                      
                      {/* Omlaag */}
                      <button 
                        onClick={() => updateTraveler(person.name, -1)}
                        className="hover:opacity-70 active:scale-95 transition-transform"
                        type="button"
                        disabled={currentValue <= 0}
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ color: textColor || '#000', opacity: currentValue <= 0 ? 0.3 : 1 }}>
                          <path d="m6 9 6 6 6-6"/>
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
        {/* De rechterkant (col-span-2) laten we voor nu leeg (komt later de 'Uw boeking' widget) */}
      </div>
    </div>
  )
}

