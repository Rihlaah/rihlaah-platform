'use client';

import { ChevronDown, ChevronUp } from 'lucide-react';

import { activePersonTypes, type PersonTypeConfig } from '@/lib/types/person-type';

import { priceRuleLabel } from './bookingPriceUtils';

import type { EventType } from '@/hooks/useBookingAnalytics';

interface PersonsSectionProps {
  personTypes: PersonTypeConfig[];
  textColor?: string | null;
  secondaryColor?: string | null;
  backgroundColor?: string | null;
  travelers: Record<string, number>;
  updateTraveler: (name: string, delta: number) => void;
  isVolgeboekt?: boolean;
  trackEvent?: (eventType: EventType, metadata?: Record<string, unknown>) => Promise<void>;
}

interface PersonRowProps {
  person: PersonTypeConfig;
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
  label: string;
}

// Whole euros with a Dutch thousands separator, matching the price labels
// elsewhere on the page ("Vaste prijs € 1.375").
function formatRuleAmount(amount: number): string {
  return new Intl.NumberFormat('nl-NL', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

function PriceRuleLine({
  person,
  textColor,
}: {
  person: PersonTypeConfig;
  textColor?: string | null;
}) {
  const label = priceRuleLabel(person.price_rule, formatRuleAmount);
  if (!label) {
    return null;
  }
  return (
    <div className="mt-1 text-lg font-medium opacity-80" style={{ color: textColor || '#000' }}>
      {label}
    </div>
  );
}

function CounterButton({
  onClick,
  disabled,
  isVolgeboekt,
  icon,
  dimmed,
  label,
}: CounterButtonProps) {
  return (
    <button
      aria-label={label}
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
  person,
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
          label={`Aantal ${person.name} verhogen`}
        />
        <CounterButton
          onClick={onDecrement}
          disabled={isDecrementDimmed}
          isVolgeboekt={false}
          icon={<ChevronDown className="h-5 w-5" style={iconStyle} />}
          dimmed={isDecrementDimmed}
          label={`Aantal ${person.name} verlagen`}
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
        <PriceRuleLine person={person} textColor={textColor} />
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
  personTypes,
  textColor,
  secondaryColor,
  backgroundColor,
  travelers,
  updateTraveler,
  isVolgeboekt = false,
  trackEvent,
}: PersonsSectionProps) {
  const personsList = activePersonTypes(personTypes);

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
