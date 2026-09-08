'use client';

import { DT_COLORS } from './DemoTravelTheme';
import { SectionHeading, Stepper } from './DemoTravelUi';

import type { PersonConfig } from '@/app/(public)/book/[orgSlug]/[tripSlug]/useBookingFlow';
import type { EventType } from '@/hooks/useBookingAnalytics';

interface PersonConfigWithDescription extends PersonConfig {
  description?: string;
}

interface DemoTravelPersonsProps {
  personsConfig: PersonConfig[] | string | null | undefined;
  travelers: Record<string, number>;
  updateTraveler: (name: string, delta: number) => void;
  isSoldOut: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

const DEFAULT_PERSONS: PersonConfigWithDescription[] = [
  { name: 'Volwassenen', description: 'Vanaf 12 jaar', active: true, sortOrder: 1 },
  { name: 'Kinderen', description: '2 t/m 11 jaar', active: true, sortOrder: 2 },
  { name: "Baby's", description: '0 t/m 1 jaar', active: true, sortOrder: 3 },
];

function parsePersonsList(
  personsConfig: PersonConfig[] | string | null | undefined,
): PersonConfigWithDescription[] {
  if (!personsConfig) {
    return DEFAULT_PERSONS;
  }
  let parsed: unknown = personsConfig;
  if (typeof personsConfig === 'string') {
    try {
      parsed = JSON.parse(personsConfig);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) {
    return [];
  }
  return (parsed as PersonConfigWithDescription[])
    .filter((person) => person.active !== false)
    .sort((personA, personB) => {
      const orderA = personA.sortOrder ?? personA.order ?? 999;
      const orderB = personB.sortOrder ?? personB.order ?? 999;
      return orderA - orderB;
    });
}

function PersonRow({
  person,
  value,
  onIncrement,
  onDecrement,
  isSoldOut,
}: {
  person: PersonConfigWithDescription;
  value: number;
  onIncrement: () => void;
  onDecrement: () => void;
  isSoldOut: boolean;
}) {
  // Same loop-item card treatment as the room/extras cards (spec §8.2).
  return (
    <div
      className="flex items-center justify-between gap-4 rounded-[10px] bg-white p-4"
      style={{ boxShadow: '0px 0px 93px 10px rgba(0,0,0,0.051)' }}
    >
      <div>
        <div className="font-bold" style={{ color: DT_COLORS.dark }}>
          {person.name}
        </div>
        {person.description && (
          <div className="mt-0.5 text-xs opacity-60" style={{ color: DT_COLORS.dark }}>
            {person.description}
          </div>
        )}
      </div>
      <Stepper
        value={value}
        onIncrement={onIncrement}
        onDecrement={onDecrement}
        disabled={isSoldOut}
      />
    </div>
  );
}

function buildIncrementHandler(props: DemoTravelPersonsProps, personName: string) {
  return () => {
    props.updateTraveler(personName, 1);
    if (props.trackEvent) {
      props.trackEvent('interaction_persons', { personType: personName, delta: 1 }).catch(() => {});
    }
  };
}

export default function DemoTravelPersons(props: DemoTravelPersonsProps) {
  const personsList = parsePersonsList(props.personsConfig);

  return (
    <section>
      <SectionHeading>1. Aantal personen</SectionHeading>
      <div className="space-y-4">
        {personsList.map((person) => (
          <PersonRow
            key={person.name}
            person={person}
            value={props.travelers[person.name] || 0}
            onIncrement={buildIncrementHandler(props, person.name)}
            onDecrement={() => props.updateTraveler(person.name, -1)}
            isSoldOut={props.isSoldOut}
          />
        ))}
      </div>
    </section>
  );
}
