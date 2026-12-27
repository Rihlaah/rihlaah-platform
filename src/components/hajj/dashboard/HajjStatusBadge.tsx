'use client';

import { useTranslations } from 'next-intl';

import type { HajjRegistrationStatus } from '@/lib/services/hajj-dashboard/registration-status';

type ShownStatus = HajjRegistrationStatus | 'waiting';

const TONES: Record<ShownStatus, string> = {
  new: 'bg-blue-100 text-blue-800',
  waiting: 'bg-amber-100 text-amber-900',
  package_bought: 'bg-green-100 text-green-800',
  no_package: 'bg-gray-100 text-gray-800',
  converted: 'bg-green-100 text-green-800',
  cancelled: 'bg-gray-200 text-gray-700',
};

interface HajjStatusBadgeProps {
  status: HajjRegistrationStatus;
  /** When the package question was sent: a new registration then waits for the customer. */
  packageCheckRequestedAt?: string | null;
}

export default function HajjStatusBadge(props: HajjStatusBadgeProps) {
  const { status, packageCheckRequestedAt } = props;
  const translate = useTranslations('hajj.dashboard');
  const shown: ShownStatus = status === 'new' && packageCheckRequestedAt ? 'waiting' : status;
  return (
    <span
      className={`inline-block rounded-full px-3 py-1 text-sm font-medium whitespace-nowrap ${TONES[shown]}`}
    >
      {translate(`status.${shown}`)}
    </span>
  );
}
