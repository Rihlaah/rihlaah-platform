'use client';

import { DT_COLORS } from './DemoTravelTheme';
import { SectionHeading, Stepper } from './DemoTravelUi';

import type { PersonConfig } from '@/app/(public)/book/[orgSlug]/[tripSlug]/useBookingFlow';

interface PersonConfigWithDescription extends PersonConfig {
  description?: string;
}

interface DemoTravelPersonsProps {
  personsConfig: PersonConfig[] | string | null | undefined;
  travelers: Record<string, number>;
  updateTraveler: (name: string, delta: number) => void;
  isSoldOut: boolean;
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
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl bg-white p-5 shadow-sm">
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
            onIncrement={() => props.updateTraveler(person.name, 1)}
            onDecrement={() => props.updateTraveler(person.name, -1)}
            isSoldOut={props.isSoldOut}
          />
        ))}
      </div>
    </section>
  );
}
