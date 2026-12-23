'use client';

import { useTranslations } from 'next-intl';

import { Minus, Plus } from 'lucide-react';

import {
  canAssignMore,
  describeAutoAssignedExtra,
  remainingToAssign,
} from '@/lib/booking-extras/extras-assignment';
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { Settings } from './ProfileFormFields';
import type {
  BookedExtraAssignment,
  ExtraQuantities,
} from '@/lib/booking-extras/extras-assignment';

export interface ExtrasPilgrimOption {
  id: string;
  name: string;
}

interface ExtrasAssignmentSectionProps {
  manualExtras: BookedExtraAssignment[];
  automaticExtras: BookedExtraAssignment[];
  pilgrims: ExtrasPilgrimOption[];
  quantities: ExtraQuantities;
  settings: Settings;
  onChange: (extraCode: string, pilgrimId: string, delta: 1 | -1) => void;
}

interface StepperProps {
  label: string;
  value: number;
  canDecrease: boolean;
  canIncrease: boolean;
  buttonColor: string;
  onChange: (delta: 1 | -1) => void;
}

function Stepper({ label, value, canDecrease, canIncrease, buttonColor, onChange }: StepperProps) {
  const translate = useTranslations('pilgrims.bookingExtras');
  const buttonClass =
    'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-gray-700 disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <div className="flex shrink-0 items-center gap-3">
      <button
        type="button"
        aria-label={translate('less', { label })}
        disabled={!canDecrease}
        onClick={() => onChange(-1)}
        className={buttonClass}
        style={{ borderColor: buttonColor }}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="w-6 text-center text-lg font-semibold text-gray-900" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        aria-label={translate('more', { label })}
        disabled={!canIncrease}
        onClick={() => onChange(1)}
        className={buttonClass}
        style={{ borderColor: buttonColor }}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

interface ExtraBlockProps {
  extra: BookedExtraAssignment;
  pilgrims: ExtrasPilgrimOption[];
  quantities: Record<string, number>;
  buttonColor: string;
  onChange: (pilgrimId: string, delta: 1 | -1) => void;
}

function ExtraBlock({ extra, pilgrims, quantities, buttonColor, onChange }: ExtraBlockProps) {
  const translate = useTranslations('public.completeProfile.extras');
  const translateStepper = useTranslations('pilgrims.bookingExtras');
  const locale = useAppLocale();
  const remaining = remainingToAssign(extra.booked_quantity, quantities);
  return (
    <section aria-label={extra.extra_name} data-testid={`extra-section-${extra.extra_code}`}>
      <h3 className="text-lg font-semibold break-words text-gray-900">{extra.extra_name}</h3>
      <p
        className="mt-1 mb-3 text-base font-medium text-gray-600"
        data-testid={`extra-remaining-${extra.extra_code}`}
      >
        {translate('remaining', { remaining })}
        <span className="font-normal text-gray-500">
          {' '}
          {translate('ofBooked', { booked: extra.booked_quantity })}
        </span>
      </p>
      <ul className="divide-y divide-gray-100">
        {pilgrims.map((pilgrim) => (
          <li key={pilgrim.id} className="flex items-center justify-between gap-4 py-2">
            <span className="min-w-0 text-base break-words text-gray-700">{pilgrim.name}</span>
            <Stepper
              label={translateStepper('stepperLabel', {
                extra: isolateLeftToRight(extra.extra_name, locale),
                pilgrim: isolateLeftToRight(pilgrim.name, locale),
              })}
              value={quantities[pilgrim.id] ?? 0}
              canDecrease={(quantities[pilgrim.id] ?? 0) > 0}
              canIncrease={remaining > 0 && canAssignMore(extra, quantities[pilgrim.id] ?? 0)}
              buttonColor={buttonColor}
              onChange={(delta) => onChange(pilgrim.id, delta)}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function ExtrasAssignmentSection({
  manualExtras,
  automaticExtras,
  pilgrims,
  quantities,
  settings,
  onChange,
}: ExtrasAssignmentSectionProps) {
  const translate = useTranslations('public.completeProfile.extras');
  const locale = useAppLocale();
  if (manualExtras.length === 0 && automaticExtras.length === 0) {
    return null;
  }
  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-lg" data-testid="extras-assignment">
      <h2 className="mb-2 text-2xl font-semibold text-gray-900">{translate('title')}</h2>
      {manualExtras.length > 0 && <p className="mb-6 text-gray-600">{translate('intro')}</p>}
      <div className="space-y-8">
        {manualExtras.map((extra) => (
          <ExtraBlock
            key={extra.extra_code}
            extra={extra}
            pilgrims={pilgrims}
            quantities={quantities[extra.extra_code] ?? {}}
            buttonColor={settings.buttonColor}
            onChange={(pilgrimId, delta) => onChange(extra.extra_code, pilgrimId, delta)}
          />
        ))}
      </div>
      {automaticExtras.length > 0 && (
        <ul className="mt-6 space-y-1 text-sm text-gray-600" data-testid="extras-auto-assigned">
          {automaticExtras.map((extra) => (
            <li key={extra.extra_code} className="break-words">
              {
                describeAutoAssignedExtra(
                  { ...extra, extra_name: isolateLeftToRight(extra.extra_name, locale) },
                  pilgrims.length,
                  translate,
                ).text
              }
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
