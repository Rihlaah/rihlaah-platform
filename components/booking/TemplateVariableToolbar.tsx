'use client'

import { useState } from 'react'

interface TemplateVariableToolbarProps {
  onInsert: (variable: string) => void
}

interface TemplateVariable {
  placeholder: string
  label: string
  description: string
}

const TEMPLATE_VARIABLES: TemplateVariable[] = [
  {
    placeholder: '{{reisnaam}}',
    label: 'Reisnaam',
    description: 'Voegt de naam van de reis in'
  },
  {
    placeholder: '{{startdatum}}',
    label: 'Startdatum',
    description: 'Voegt de startdatum van de reis in (bijv. "13 november 2025")'
  },
  {
    placeholder: '{{einddatum}}',
    label: 'Einddatum',
    description: 'Voegt de einddatum van de reis in (bijv. "23 november 2025")'
  },
  {
    placeholder: '{{dagen}}',
    label: 'Dagen',
    description: 'Voegt het aantal dagen van de reis in'
  },
  {
    placeholder: '{{nachten}}',
    label: 'Nachten',
    description: 'Voegt het aantal nachten van de reis in'
  },
  {
    placeholder: '{{vlucht_heen}}',
    label: 'Vlucht heen',
    description: 'Voegt de airline van de heenvlucht in'
  },
  {
    placeholder: '{{vlucht_terug}}',
    label: 'Vlucht terug',
    description: 'Voegt de airline van de terugvlucht in'
  },
  {
    placeholder: '{{hotel_mekka}}',
    label: 'Hotel Mekka',
    description: 'Voegt de naam van het hotel in Mekka in'
  },
  {
    placeholder: '{{hotel_medina}}',
    label: 'Hotel Medina',
    description: 'Voegt de naam van het hotel in Medina in'
  },
  {
    placeholder: '{{nachten_mekka}}',
    label: 'Nachten Mekka',
    description: 'Voegt het totaal aantal nachten in Mekka in'
  },
  {
    placeholder: '{{nachten_medina}}',
    label: 'Nachten Medina',
    description: 'Voegt het totaal aantal nachten in Medina in'
  },
  {
    placeholder: '{{prijs_extra_paspoort}}',
    label: 'Prijs Paspoort',
    description: 'Voegt de prijs van het paspoort extra in (bijv. "€ 150,00")'
  }
]

export default function TemplateVariableToolbar({ onInsert }: TemplateVariableToolbarProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)

  const handleClick = (variable: string) => {
    onInsert(variable)
  }

  return (
    <div className="flex flex-wrap gap-2 p-3 bg-gray-50 rounded-lg border border-gray-300 shadow-sm">
      {TEMPLATE_VARIABLES.map((variable, index) => (
        <button
          key={variable.placeholder}
          type="button"
          onClick={() => handleClick(variable.placeholder)}
          onMouseEnter={() => setHoveredIndex(index)}
          onMouseLeave={() => setHoveredIndex(null)}
          className={`
            relative px-3 py-1.5 text-xs font-medium rounded-md transition-all duration-200
            bg-white border border-gray-300 text-gray-700
            hover:bg-blue-50 hover:border-blue-400 hover:text-blue-700
            active:scale-95
            focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1
          `}
          title={variable.description}
        >
          {variable.label}
          {hoveredIndex === index && (
            <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-2 py-1 bg-gray-900 text-white text-xs rounded whitespace-nowrap z-10 pointer-events-none">
              {variable.description}
              <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-1">
                <div className="border-4 border-transparent border-t-gray-900"></div>
              </div>
            </div>
          )}
        </button>
      ))}
    </div>
  )
}

