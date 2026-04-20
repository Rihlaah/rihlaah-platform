'use client';

import { ChevronDown, ChevronUp } from 'lucide-react';

import type { EventType } from '@/hooks/useBookingAnalytics';

interface PersonConfig {
  name: string;
  description?: string;
  active?: boolean;
  sortOrder?: number;
  order?: number;
}

interface PersonsSectionProps {
  personsConfig: PersonConfig[] | string | null | undefined;
  textColor?: string | null;
  secondaryColor?: string | null;
  backgroundColor?: string | null;
  travelers: Record<string, number>;
  updateTraveler: (name: string, delta: number) => void;
  isVolgeboekt?: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

const DEFAULT_PERSONS: PersonConfig[] = [
  { name: 'Volwassenen', description: 'Vanaf 12 jaar', active: true, sortOrder: 1 },
  { name: 'Kinderen', description: '2 t/m 11 jaar', active: true, sortOrder: 2 },
  { name: "Baby's", description: '0 t/m 1 jaar', active: true, sortOrder: 3 },
];

function parsePersonsConfig(
  personsConfig: PersonConfig[] | string | null | undefined,
): PersonConfig[] {
  if (!personsConfig) {
    return DEFAULT_PERSONS;
  }

  if (typeof personsConfig === 'string') {
    try {
      const parsed: unknown = JSON.parse(personsConfig);
      if (!Array.isArray(parsed)) {
        return [];
      }
      return parsed as PersonConfig[];
    } catch {
      return [];
    }
  }

  return Array.isArray(personsConfig) ? personsConfig : [];
}

function sortByOrder(personA: PersonConfig, personB: PersonConfig): number {
  const orderA = personA.sortOrder ?? personA.order ?? 999;
  const orderB = personB.sortOrder ?? personB.order ?? 999;
  return orderA - orderB;
}

function getActivePersonsList(
  personsConfig: PersonConfig[] | string | null | undefined,
): PersonConfig[] {
  const parsed = parsePersonsConfig(personsConfig);
  return parsed.filter((person) => person.active !== false).sort(sortByOrder);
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
  const personsList = getActivePersonsList(personsConfig);

  return (
    <div>
      {/* Header */}
      <h2 className="mb-6 text-2xl font-bold" style={{ color: textColor || '#000' }}>
        1. Aantal personen
      </h2>

      {/* Lijst */}
      <div className="flex flex-col gap-4">
        {personsList.map((person, index) => {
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
                <span
                  className="min-w-[20px] text-center text-2xl font-bold"
                  style={{ color: textColor || '#000' }}
                >
                  {currentValue}
                </span>

                <div className="flex flex-col gap-1">
                  <button
                    onClick={() => {
                      updateTraveler(person.name, 1);
                      if (trackEvent) {
                        trackEvent('interaction_persons', {
                          personType: person.name,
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
