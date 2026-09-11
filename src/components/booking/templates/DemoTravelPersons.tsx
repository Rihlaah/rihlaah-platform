'use client';

import { DT_CARD_SHADOW_OFFSET, DT_COLORS } from './DemoTravelTheme';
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

// Reference persons row (card #214): white, 10px radius, 30px vertical /
// 36px left / 20px right padding, offset loop shadow; the name is 24px /
// 500 (not bold) with a 16px muted description. A 13px right border turns
// gold as soon as a count is entered (card #218) and stays transparent
// otherwise so the width never shifts.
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
    <div
      className="flex items-center justify-between gap-4 rounded-[10px] border-r-[13px] bg-white py-[30px] pr-5 pl-6 sm:pl-9"
      style={{
        boxShadow: DT_CARD_SHADOW_OFFSET,
        borderColor: value > 0 ? DT_COLORS.gold : 'transparent',
      }}
    >
      <div>
        <h3
          className="mt-2 text-[18px] leading-[1.1] font-medium md:text-[24px]"
          style={{ color: DT_COLORS.dark }}
        >
          {person.name}
        </h3>
        {person.description && (
          <p className="text-[16px] leading-[24px]" style={{ color: DT_COLORS.muted }}>
            {person.description}
          </p>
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
      <SectionHeading spacing={48}>1. Aantal personen</SectionHeading>
      <div className="space-y-5">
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
