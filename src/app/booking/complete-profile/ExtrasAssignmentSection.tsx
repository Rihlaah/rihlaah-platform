'use client';

import { useTranslations } from 'next-intl';

import { Minus, Plus } from 'lucide-react';

import {
  canAssignMore,
  describeAutoAssignedExtra,
  remainingToAssign,
} from '@/lib/booking-extras/extras-assignment';
import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { useAppLocale } from '@/hooks/useAppLocale';

import { EveryoneHasUpgrade, hasBed, RoomlessNote, SplitHotelsAlert } from './UpgradeAssignment';

import type { Settings } from './ProfileFormFields';
import type {
  BookedExtraAssignment,
  ExtraQuantities,
} from '@/lib/booking-extras/extras-assignment';
import type { UpgradeStay } from '@/lib/booking-extras/upgrade-stay';

export interface ExtrasPilgrimOption {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  /** Card #802: false for a person without a bed; absent counts as a bed. */
  hasBed?: boolean;
  isMainBooker?: boolean;
}

interface ExtrasAssignmentSectionProps {
  manualExtras: BookedExtraAssignment[];
  automaticExtras: BookedExtraAssignment[];
  pilgrims: ExtrasPilgrimOption[];
  /** Card #802: the upgrade hotels of the trip. */
  upgradeStays?: UpgradeStay[];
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
  stay?: UpgradeStay;
  onChange: (pilgrimId: string, delta: 1 | -1) => void;
}

function ExtraBlock(props: ExtraBlockProps) {
  const { extra, pilgrims, quantities, buttonColor, stay, onChange } = props;
  // Card #802: a hotel upgrade is for persons with a bed only.
  const isUpgrade = isUpgradeExtra(extra);
  const choosable = isUpgrade ? pilgrims.filter(hasBed) : pilgrims;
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
          {isUpgrade && ` ${translate('maxOnePerPerson')}`}
        </span>
      </p>
      <ul className="divide-y divide-gray-100">
        {choosable.map((pilgrim) => (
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
      {stay && stay.city && (
        <SplitHotelsAlert extra={extra} stay={stay} pilgrims={pilgrims} quantities={quantities} />
      )}
    </section>
  );
}

function AutoAssignedList({
  extras,
  travellers,
}: {
  extras: BookedExtraAssignment[];
  travellers: number;
}) {
  const translate = useTranslations('public.completeProfile.extras');
  const locale = useAppLocale();
  if (extras.length === 0) {
    return null;
  }
  return (
    <ul className="mt-6 space-y-1 text-sm text-gray-600" data-testid="extras-auto-assigned">
      {extras.map((extra) => (
        <li key={extra.extra_code} className="break-words">
          {
            describeAutoAssignedExtra(
              { ...extra, extra_name: isolateLeftToRight(extra.extra_name, locale) },
              travellers,
              translate,
            ).text
          }
        </li>
      ))}
    </ul>
  );
}

const stayOf = (extra: BookedExtraAssignment, stays: UpgradeStay[]) =>
  isUpgradeExtra(extra)
    ? stays.find((stay) => stay.upgradeHotelId === extra.trip_accommodation_id)
    : undefined;

/** Card #802: the upgrades that everyone with a bed has, when there is more than one traveller. */
function splitSharedUpgrades(
  automaticExtras: BookedExtraAssignment[],
  pilgrims: ExtrasPilgrimOption[],
  stays: UpgradeStay[],
) {
  const bedCount = pilgrims.filter(hasBed).length;
  const shared = automaticExtras.flatMap((extra) => {
    const stay = stayOf(extra, stays);
    const isShared = pilgrims.length > 1 && extra.booked_quantity === bedCount;
    return stay?.city && isShared ? [{ extra, stay }] : [];
  });
  const sharedExtras = new Set(shared.map((entry) => entry.extra));
  return {
    sharedStays: shared.map((entry) => entry.stay),
    sentences: automaticExtras.filter((extra) => !sharedExtras.has(extra)),
  };
}

export default function ExtrasAssignmentSection({
  manualExtras,
  automaticExtras,
  pilgrims,
  upgradeStays = [],
  quantities,
  settings,
  onChange,
}: ExtrasAssignmentSectionProps) {
  const translate = useTranslations('public.completeProfile.extras');
  if (manualExtras.length === 0 && automaticExtras.length === 0) {
    return null;
  }
  const { sharedStays, sentences } = splitSharedUpgrades(automaticExtras, pilgrims, upgradeStays);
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
            stay={stayOf(extra, upgradeStays)}
            onChange={(pilgrimId, delta) => onChange(extra.extra_code, pilgrimId, delta)}
          />
        ))}
      </div>
      {manualExtras.some(isUpgradeExtra) && <RoomlessNote pilgrims={pilgrims} />}
      <EveryoneHasUpgrade pilgrims={pilgrims} stays={sharedStays} />
      <AutoAssignedList extras={sentences} travellers={pilgrims.length} />
    </div>
  );
}
