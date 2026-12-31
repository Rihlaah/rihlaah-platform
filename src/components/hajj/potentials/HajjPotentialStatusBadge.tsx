'use client';

import { useTranslations } from 'next-intl';

import type { HajjPotentialStatus } from '@/lib/services/hajj-potentials/potential-types';

const TONES: Record<HajjPotentialStatus, string> = {
  new: 'bg-blue-100 text-blue-800',
  incomplete: 'bg-amber-100 text-amber-900',
  handled: 'bg-green-100 text-green-800',
};

export default function HajjPotentialStatusBadge({ status }: { status: HajjPotentialStatus }) {
  const translate = useTranslations('hajj.dashboard.potentials.status');
  return (
    <span
      className={`inline-block rounded-full px-3 py-1 text-sm font-medium whitespace-nowrap ${TONES[status]}`}
    >
      {translate(status)}
    </span>
  );
}
