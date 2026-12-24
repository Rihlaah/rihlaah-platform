'use client';

import { useTranslations } from 'next-intl';

import { type ExtraPersons } from '@/lib/booking-extras/extra-limits';
import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';

interface UpgradeMaximumHintProps {
  extra: { category?: string | null };
  count: number;
  persons: ExtraPersons;
  /** The narrow layouts leave out who counts. */
  short?: boolean;
  className?: string;
}

function HintText({ persons, short, className }: Omit<UpgradeMaximumHintProps, 'extra' | 'count'>) {
  const translate = useTranslations('public.booking.extras');
  const text = short
    ? translate('upgradeMaximumShort')
    : translate('upgradeMaximum', { count: persons.withBed });
  return <p className={`font-bold text-amber-700 ${className ?? 'text-sm'}`}>{text}</p>;
}

/** Card #802: why the plus button of a hotel upgrade stops. */
export default function UpgradeMaximumHint({ extra, count, ...text }: UpgradeMaximumHintProps) {
  const { withBed } = text.persons;
  if (!isUpgradeExtra(extra) || withBed === 0 || count < withBed) {
    return null;
  }
  return <HintText {...text} />;
}
