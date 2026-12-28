'use client';

import React from 'react';
import { useTranslations } from 'next-intl';

import { formatNumber } from '@/lib/i18n/format';
import { type EnabledLocale } from '@/lib/i18n/locale-registry';
import { useAppLocale } from '@/hooks/useAppLocale';
import { usePersonTypeTexts } from '@/hooks/usePersonTypeTexts';

import type { PersonTypeConfig } from '@/lib/types/person-type';

import { priceRuleLabel } from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';

interface MobilePersonsStepProps {
  personsList: PersonTypeConfig[];
  travelers: Record<string, number>;
  updateTraveler: (name: string, delta: number) => void;
  isSoldOut: boolean;
  backgroundColor: string;
}

interface VerticalCounterProps {
  value: number;
  onIncrement: () => void;
  onDecrement: () => void;
  isSoldOut: boolean;
  backgroundColor: string;
}

function ChevronUpIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m18 15-6-6-6 6" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function VerticalCounter({
  value,
  onIncrement,
  onDecrement,
  isSoldOut,
  backgroundColor,
}: VerticalCounterProps) {
  const translate = useTranslations('public.booking.mobile');
  const containerClass = `flex h-24 w-12 flex-col items-center justify-between rounded-xl border border-gray-100/50 shadow-sm ${isSoldOut ? 'opacity-50' : ''}`;
  const incrementClass = `flex h-9 w-full items-center justify-center text-gray-600 transition-colors hover:text-gray-900 ${isSoldOut ? 'cursor-not-allowed opacity-50' : ''}`;

  return (
    <div className={containerClass} style={{ backgroundColor: backgroundColor || '#f3f4f6' }}>
      <button
        onClick={onIncrement}
        className={incrementClass}
        type="button"
        disabled={isSoldOut}
        aria-label={translate('more')}
      >
        <ChevronUpIcon />
      </button>
      <div className="flex flex-1 items-center justify-center text-base font-bold text-gray-900">
        {value}
      </div>
      <button
        onClick={onDecrement}
        className="flex h-9 w-full items-center justify-center text-gray-600 transition-colors hover:text-gray-900 disabled:opacity-30"
        type="button"
        disabled={isSoldOut || value <= 0}
        aria-label={translate('less')}
      >
        <ChevronDownIcon />
      </button>
    </div>
  );
}

// Whole euros with the reader's thousands separator, matching the desktop
// persons section ("Vaste prijs € 1.375").
function formatRuleAmount(amount: number, locale: EnabledLocale): string {
  return formatNumber(amount, locale, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function PersonRow({
  person,
  currentValue,
  updateTraveler,
  isSoldOut,
  backgroundColor,
}: {
  person: PersonTypeConfig;
  currentValue: number;
  updateTraveler: (name: string, delta: number) => void;
  isSoldOut: boolean;
  backgroundColor: string;
}) {
  const locale = useAppLocale();
  const texts = usePersonTypeTexts()(person);
  const priceRuleText = useTranslations('public.booking.priceRule');
  const ruleLabel = priceRuleLabel(
    person.price_rule,
    (amount) => formatRuleAmount(amount, locale),
    priceRuleText,
  );
  return (
    <div className="mx-4 mb-3 flex items-center justify-between rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
      <div>
        <div className="font-bold text-gray-900">
          <bdi>{texts.name}</bdi>
        </div>
        {texts.description && (
          <div className="text-xs text-gray-500">
            <bdi>{texts.description}</bdi>
          </div>
        )}
        {ruleLabel && <div className="text-xs font-medium text-gray-700">{ruleLabel}</div>}
      </div>
      <VerticalCounter
        value={currentValue}
        onIncrement={() => updateTraveler(person.name, 1)}
        onDecrement={() => updateTraveler(person.name, -1)}
        isSoldOut={isSoldOut}
        backgroundColor={backgroundColor}
      />
    </div>
  );
}

export default function MobilePersonsStep({
  personsList,
  travelers,
  updateTraveler,
  isSoldOut,
  backgroundColor,
}: MobilePersonsStepProps) {
  const translate = useTranslations('public.booking.persons');
  return (
    <div className="mb-6">
      <h2 className="mb-3 px-4 text-lg font-bold">{translate('title')}</h2>
      <div className="space-y-3">
        {personsList.map((person, index) => (
          <PersonRow
            key={index}
            person={person}
            currentValue={travelers[person.name] || 0}
            updateTraveler={updateTraveler}
            isSoldOut={isSoldOut}
            backgroundColor={backgroundColor}
          />
        ))}
      </div>
    </div>
  );
}

export type { MobilePersonsStepProps };
