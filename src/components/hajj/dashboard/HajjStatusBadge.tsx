'use client';

import { useTranslations } from 'next-intl';

import type { HajjRegistrationStatus } from '@/lib/services/hajj-dashboard/registration-status';

const TONES: Record<HajjRegistrationStatus, string> = {
  new: 'bg-blue-100 text-blue-800',
  package_bought: 'bg-yellow-100 text-yellow-800',
  no_package: 'bg-orange-100 text-orange-800',
  converted: 'bg-green-100 text-green-800',
  cancelled: 'bg-gray-200 text-gray-700',
};

export default function HajjStatusBadge({ status }: { status: HajjRegistrationStatus }) {
  const translate = useTranslations('hajj.dashboard');
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${TONES[status]}`}>
      {translate(`status.${status}`)}
    </span>
  );
}
