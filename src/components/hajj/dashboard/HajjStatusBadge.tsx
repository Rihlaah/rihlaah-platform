'use client';

import { useTranslations } from 'next-intl';

import type { HajjDisplayStatus } from '@/lib/services/hajj-dashboard/registration-status';

const TONES: Record<HajjDisplayStatus, string> = {
  new: 'bg-blue-100 text-blue-800',
  waiting: 'bg-amber-100 text-amber-900',
  package_bought: 'bg-indigo-100 text-indigo-800',
  ready: 'bg-green-100 text-green-800',
  no_package: 'bg-gray-100 text-gray-800',
  converted: 'bg-teal-100 text-teal-900',
  cancelled: 'bg-gray-200 text-gray-700',
};

export default function HajjStatusBadge({ status }: { status: HajjDisplayStatus }) {
  const translate = useTranslations('hajj.dashboard');
  return (
    <span
      className={`inline-block rounded-full px-3 py-1 text-sm font-medium whitespace-nowrap ${TONES[status]}`}
    >
      {translate(`status.${status}`)}
    </span>
  );
}
