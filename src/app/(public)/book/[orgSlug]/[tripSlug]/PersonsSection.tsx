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

interface PersonRowProps {
  person: PersonConfig;
  currentValue: number;
  textColor?: string | null;
  secondaryColor?: string | null;
  backgroundColor?: string | null;
  isVolgeboekt: boolean;
  onIncrement: () => void;
  onDecrement: () => void;
}

interface CounterButtonProps {
  onClick: () => void;
  disabled: boolean;
  isVolgeboekt: boolean;
  icon: React.ReactNode;
  dimmed: boolean;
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

function CounterButton({ onClick, disabled, isVolgeboekt, icon, dimmed }: CounterButtonProps) {
  return (
    <button
      onClick={onClick}
      className={`transition-opacity hover:opacity-60 ${isVolgeboekt ? 'cursor-not-allowed opacity-50' : ''}`}
      type="button"
      disabled={disabled}
      style={{ opacity: dimmed ? 0.3 : undefined }}
    >
      {icon}
    </button>
  );
}

function PersonCounter({
  currentValue,
  textColor,
  backgroundColor,
  isVolgeboekt,
  onIncrement,
  onDecrement,
}: Omit<PersonRowProps, 'secondaryColor'>) {
  const iconStyle = { color: textColor || '#000' };
  const isDecrementDimmed = isVolgeboekt || currentValue <= 0;

  return (
    <div
      className={`flex items-center gap-4 rounded-2xl px-5 py-3 select-none ${isVolgeboekt ? 'opacity-50' : ''}`}
      style={{ backgroundColor: backgroundColor || '#f3f4f6' }}
    >
      <span
        className="min-w-5 text-center text-2xl font-bold"
        style={{ color: textColor || '#000' }}
      >
        {currentValue}
      </span>

      <div className="flex flex-col gap-1">
        <CounterButton
          onClick={onIncrement}
          disabled={isVolgeboekt}
          isVolgeboekt={isVolgeboekt}
          icon={<ChevronUp className="h-5 w-5" style={iconStyle} />}
          dimmed={false}
        />
        <CounterButton
          onClick={onDecrement}
          disabled={isDecrementDimmed}
          isVolgeboekt={false}
          icon={<ChevronDown className="h-5 w-5" style={iconStyle} />}
          dimmed={isDecrementDimmed}
        />
      </div>
    </div>
  );
}

function PersonRow({
  person,
  currentValue,
  textColor,
  secondaryColor,
  backgroundColor,
  isVolgeboekt,
  onIncrement,
  onDecrement,
}: PersonRowProps) {
  return (
    <div
      className="flex items-center justify-between rounded-2xl border border-gray-100/50 p-6 shadow-sm"
      style={{ backgroundColor: secondaryColor || '#fff' }}
    >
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

      <PersonCounter
        person={person}
        currentValue={currentValue}
        textColor={textColor}
        backgroundColor={backgroundColor}
        isVolgeboekt={isVolgeboekt}
        onIncrement={onIncrement}
        onDecrement={onDecrement}
      />
    </div>
  );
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

  function buildIncrementHandler(personName: string) {
    return () => {
      updateTraveler(personName, 1);
      if (trackEvent) {
        trackEvent('interaction_persons', { personType: personName, delta: 1 }).catch(() => {});
      }
    };
  }

  return (
    <div>
      <h2 className="mb-6 text-2xl font-bold" style={{ color: textColor || '#000' }}>
        1. Aantal personen
      </h2>

      <div className="flex flex-col gap-4">
        {personsList.map((person, index) => (
          <PersonRow
            key={index}
            person={person}
            currentValue={travelers[person.name] || 0}
            textColor={textColor}
            secondaryColor={secondaryColor}
            backgroundColor={backgroundColor}
            isVolgeboekt={isVolgeboekt}
            onIncrement={buildIncrementHandler(person.name)}
            onDecrement={() => updateTraveler(person.name, -1)}
          />
        ))}
      </div>
    </div>
  );
}
