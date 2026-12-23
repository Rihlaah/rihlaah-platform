'use client';

import { useTranslations } from 'next-intl';

import { remainingToAssign } from '@/lib/booking-extras/extras-assignment';
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { formatList } from '@/lib/i18n/format';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { ExtrasPilgrimOption } from './ExtrasAssignmentSection';
import type { BookedExtraAssignment } from '@/lib/booking-extras/extras-assignment';
import type { UpgradeStay } from '@/lib/booking-extras/upgrade-stay';

/** Card #802: what the form says about who sleeps where with a hotel upgrade. */

const firstNameOf = (pilgrim: ExtrasPilgrimOption) => pilgrim.firstName || pilgrim.name;

export const hasBed = (pilgrim: ExtrasPilgrimOption) => pilgrim.hasBed !== false;

function useNames() {
  const locale = useAppLocale();
  const isolate = (text: string) => isolateLeftToRight(text, locale);
  const list = (pilgrims: ExtrasPilgrimOption[]) =>
    formatList(
      pilgrims.map((pilgrim) => isolate(firstNameOf(pilgrim))),
      locale,
    );
  return { isolate, list };
}

/** Says that the persons without a bed are not listed, and with whom they sleep. */
export function RoomlessNote({ pilgrims }: { pilgrims: ExtrasPilgrimOption[] }) {
  const translate = useTranslations('public.completeProfile.extras');
  const fallbackBooker = useTranslations('pilgrims.detail.dependent')('mainBooker');
  const { isolate, list } = useNames();
  const roomless = pilgrims.filter((pilgrim) => !hasBed(pilgrim));
  if (roomless.length === 0) {
    return null;
  }
  const booker = pilgrims.find((pilgrim) => pilgrim.isMainBooker);
  return (
    <p className="mt-3 text-sm text-gray-500" data-testid="extras-roomless-note">
      {translate('roomlessNote', {
        count: roomless.length,
        names: list(roomless),
        booker: booker ? isolate(firstNameOf(booker)) : fallbackBooker,
      })}
    </p>
  );
}

interface SplitAlertProps {
  extra: BookedExtraAssignment;
  stay: UpgradeStay;
  pilgrims: ExtrasPilgrimOption[];
  quantities: Record<string, number>;
}

/** Shown once every upgrade has a person and the persons with a bed do not all have one. */
export function SplitHotelsAlert({ extra, stay, pilgrims, quantities }: SplitAlertProps) {
  const translate = useTranslations('public.completeProfile.extras');
  const { isolate, list } = useNames();
  const sleepers = pilgrims.filter(hasBed);
  const upgraded = sleepers.filter((pilgrim) => (quantities[pilgrim.id] ?? 0) > 0);
  const others = sleepers.filter((pilgrim) => !upgraded.includes(pilgrim));
  const isComplete = remainingToAssign(extra.booked_quantity, quantities) === 0;
  if (!isComplete || upgraded.length === 0 || others.length === 0) {
    return null;
  }
  return (
    <p
      className="mt-4 rounded-lg border border-[#fee685] bg-[#fffbeb] p-3 text-sm text-[#7b3306]"
      role="alert"
    >
      <strong>{translate('splitTitle', { city: isolate(stay.city) })}</strong>{' '}
      {translate('splitWho', {
        upgraded: list(upgraded),
        upgradeHotel: isolate(stay.upgradeHotelName),
        others: list(others),
        standardHotel: isolate(stay.standardHotelName),
      })}
    </p>
  );
}

function FamilyCard({
  pilgrims,
  stays,
}: {
  pilgrims: ExtrasPilgrimOption[];
  stays: UpgradeStay[];
}) {
  const translate = useTranslations('public.completeProfile.extras');
  const { isolate } = useNames();
  const lastName = pilgrims.find((pilgrim) => pilgrim.isMainBooker)?.lastName;
  return (
    <div className="rounded-xl border border-gray-200 p-4">
      {lastName && (
        <h3 className="mb-2 text-lg font-semibold text-gray-900">
          {translate('family', { name: isolate(lastName) })}
        </h3>
      )}
      <ul className="divide-y divide-gray-100">
        {pilgrims.filter(hasBed).map((pilgrim) => (
          <li key={pilgrim.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="text-base text-gray-700">{isolate(firstNameOf(pilgrim))}</span>
            <span className="flex flex-wrap gap-1">
              {stays.map((stay) => (
                <span
                  key={stay.upgradeHotelId}
                  className="rounded-[5px] bg-[#fdc700] px-2 py-0.5 text-xs font-bold text-black"
                >
                  {isolate(stay.upgradeHotelName)}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <RoomlessNote pilgrims={pilgrims} />
    </div>
  );
}

function EveryoneCard({
  pilgrims,
  stays,
}: {
  pilgrims: ExtrasPilgrimOption[];
  stays: UpgradeStay[];
}) {
  const translate = useTranslations('public.completeProfile.extras');
  const { isolate, list } = useNames();
  const sleepers = pilgrims.filter(hasBed);
  const roomless = pilgrims.filter((pilgrim) => !hasBed(pilgrim));
  return (
    <div className="rounded-xl border border-gray-200 p-4 text-gray-700">
      <h3 className="mb-2 text-lg font-semibold text-gray-900">
        {translate('everyoneHasUpgrade')}
      </h3>
      {stays.map((stay) => (
        <p key={stay.upgradeHotelId}>
          {translate.rich('sleepIn', {
            count: sleepers.length,
            names: list(sleepers),
            city: isolate(stay.city),
            hotel: isolate(stay.upgradeHotelName),
            strong: (chunks) => <strong>{chunks}</strong>,
          })}
        </p>
      ))}
      {roomless.length > 0 && (
        <p>{translate('roomlessSleeps', { count: roomless.length, names: list(roomless) })}</p>
      )}
      <p className="mt-2 text-sm text-gray-500">{translate('questionSkipped')}</p>
    </div>
  );
}

/** Instead of the question: everyone with a bed has the upgrade of these stays. */
export function EveryoneHasUpgrade(props: {
  pilgrims: ExtrasPilgrimOption[];
  stays: UpgradeStay[];
}) {
  if (props.stays.length === 0) {
    return null;
  }
  return (
    <div className="mt-6 space-y-4" data-testid="upgrade-everyone">
      <FamilyCard {...props} />
      <EveryoneCard {...props} />
    </div>
  );
}
