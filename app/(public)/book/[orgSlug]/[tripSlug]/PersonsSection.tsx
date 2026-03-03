'use client';

import { EventType } from '@/hooks/useBookingAnalytics';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface PersonsSectionProps {
  personsConfig: any;
  textColor?: string | null;
  secondaryColor?: string | null;
  backgroundColor?: string | null;
  travelers: Record<string, number>;
  updateTraveler: (name: string, delta: number) => void;
  isVolgeboekt?: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, any>) => Promise<void>;
}

export default function PersonsSection({
  personsConfig,
  textColor,
  secondaryColor,
  backgroundColor,
  travelers,
  updateTraveler,
  isVolgeboekt = false,
  trackEvent,
}: PersonsSectionProps) {
  // Parse personsConfig and create default list if needed
  const getPersonsList = () => {
    if (!personsConfig) {
      // Fallback: Standaard Volwassenen, Kinderen, Baby's
      return [
        { name: 'Volwassenen', description: 'Vanaf 12 jaar', active: true, sortOrder: 1 },
        { name: 'Kinderen', description: '2 t/m 11 jaar', active: true, sortOrder: 2 },
        { name: "Baby's", description: '0 t/m 1 jaar', active: true, sortOrder: 3 },
      ];
    }

    // Parse if string, otherwise use as-is
    let parsed: any = personsConfig;
    if (typeof personsConfig === 'string') {
      try {
        parsed = JSON.parse(personsConfig);
      } catch (e) {
        console.error('Error parsing personsConfig:', e);
        return [];
      }
    }

    // Filter op active: true en sorteer op sortOrder
    if (Array.isArray(parsed)) {
      return parsed
        .filter((person: any) => person.active !== false)
        .sort((a: any, b: any) => {
          const orderA = a.sortOrder ?? a.order ?? 999;
          const orderB = b.sortOrder ?? b.order ?? 999;
          return orderA - orderB;
        });
    }

    return [];
  };

  const personsList = getPersonsList();

  return (
    <div>
      {/* Header */}
      <h2 className="mb-6 text-2xl font-bold" style={{ color: textColor || '#000' }}>
        1. Aantal personen
      </h2>

      {/* Lijst */}
      <div className="flex flex-col gap-4">
        {personsList.map((person: any, index: number) => {
          // Zoek huidige waarde in state (match op naam)
          const currentValue = travelers[person.name] || 0;

          return (
            <div
              key={index}
              className="flex items-center justify-between rounded-2xl border border-gray-100/50 p-6 shadow-sm"
              style={{ backgroundColor: secondaryColor || '#fff' }}
            >
              {/* LINKS: Tekst */}
              <div>
                <div className="text-2xl font-bold" style={{ color: textColor || '#000' }}>
                  {person.name}
                </div>
                {person.description && (
                  <div className="mt-1 text-lg opacity-70" style={{ color: textColor || '#000' }}>
                    {person.description}
                  </div>
                )}
              </div>

              {/* RECHTS: Counter (Custom Style) */}
              <div
                className={`flex items-center gap-4 rounded-2xl px-5 py-3 select-none ${isVolgeboekt ? 'opacity-50' : ''}`}
                style={{ backgroundColor: backgroundColor || '#f3f4f6' }}
              >
                {/* Het Getal */}
                <span
                  className="min-w-[20px] text-center text-2xl font-bold"
                  style={{ color: textColor || '#000' }}
                >
                  {currentValue}
                </span>

                {/* De Pijltjes (Stacked) */}
                <div className="flex flex-col gap-1">
                  {/* Omhoog */}
                  <button
                    onClick={() => {
                      updateTraveler(person.name, 1);
                      // Track interaction_persons when delta > 0
                      if (trackEvent) {
                        trackEvent('interaction_persons', {
                          personType: person.name,
                          delta: 1,
                        }).catch(console.error);
                      }
                    }}
                    className={`transition-opacity hover:opacity-60 ${isVolgeboekt ? 'cursor-not-allowed opacity-50' : ''}`}
                    type="button"
                    disabled={isVolgeboekt}
                  >
                    <ChevronUp className="h-5 w-5" style={{ color: textColor || '#000' }} />
                  </button>

                  {/* Omlaag */}
                  <button
                    onClick={() => updateTraveler(person.name, -1)}
                    className="transition-opacity hover:opacity-60"
                    type="button"
                    disabled={isVolgeboekt || currentValue <= 0}
                  >
                    <ChevronDown
                      className="h-5 w-5"
                      style={{
                        color: textColor || '#000',
                        opacity: isVolgeboekt || currentValue <= 0 ? 0.3 : 1,
                      }}
                    />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
