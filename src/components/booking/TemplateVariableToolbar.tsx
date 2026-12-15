'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

// Card #703: the {{token}} placeholders are inserted as they are and never
// translated; only the label and the explanation of each one come from the
// catalog (trips.templateVariables.<token>).
const TEMPLATE_VARIABLES = [
  'reisnaam',
  'startdatum',
  'einddatum',
  'dagen',
  'nachten',
  'vlucht_heen',
  'vlucht_heen_route',
  'vlucht_heen_vertrek_luchthaven',
  'vlucht_heen_aankomst_luchthaven',
  'vlucht_heen_vertrektijd',
  'vlucht_heen_aankomsttijd',
  'vlucht_terug',
  'vlucht_terug_route',
  'vlucht_terug_vertrek_luchthaven',
  'vlucht_terug_aankomst_luchthaven',
  'vlucht_terug_vertrektijd',
  'vlucht_terug_aankomsttijd',
  'hotel_mekka',
  'hotel_medina',
  'nachten_mekka',
  'nachten_medina',
  'prijs_extra_paspoort',
] as const;

interface TemplateVariableToolbarProps {
  onInsert: (variable: string) => void;
}

export default function TemplateVariableToolbar({ onInsert }: TemplateVariableToolbarProps) {
  const translate = useTranslations('trips.templateVariables');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  return (
    <div className="flex flex-wrap gap-2 rounded-lg border border-gray-300 bg-gray-50 p-3 shadow-sm">
      {TEMPLATE_VARIABLES.map((variable, index) => (
        <button
          key={variable}
          type="button"
          onClick={() => onInsert(`{{${variable}}}`)}
          onMouseEnter={() => setHoveredIndex(index)}
          onMouseLeave={() => setHoveredIndex(null)}
          className="relative rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition-all duration-200 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-1 focus:outline-none active:scale-95"
          title={translate(`${variable}.description`)}
        >
          {translate(`${variable}.label`)}
          {hoveredIndex === index && (
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 transform rounded bg-gray-900 px-2 py-1 text-xs whitespace-nowrap text-white">
              {translate(`${variable}.description`)}
              <div className="absolute top-full left-1/2 -mt-1 -translate-x-1/2 transform">
                <div className="border-4 border-transparent border-t-gray-900"></div>
              </div>
            </div>
          )}
        </button>
      ))}
    </div>
  );
}
