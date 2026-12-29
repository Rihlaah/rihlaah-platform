'use client';

import { useTranslations } from 'next-intl';

import { formatDaysAgo } from '@/lib/i18n/format';
import {
  type HajjListProgress,
  listProgressOf,
  PROGRESS_STEPS,
} from '@/lib/services/hajj-dashboard/list-progress';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

const LINE_TONES: Record<HajjListProgress['tone'], string> = {
  idle: 'text-gray-600',
  waiting: 'text-amber-900',
  ready: 'text-green-800',
  closed: 'text-gray-600',
};

function Bar({ done, tone }: HajjListProgress) {
  const translate = useTranslations('hajj.dashboard.progress');
  const filled = tone === 'closed' ? 'bg-gray-400' : 'bg-yellow-400';
  return (
    <span
      role="img"
      aria-label={translate('bar', { done, total: PROGRESS_STEPS })}
      className="grid grid-cols-4 gap-1"
    >
      {Array.from({ length: PROGRESS_STEPS }, (_, step) => (
        <span key={step} className={`h-1.5 rounded-full ${step < done ? filled : 'bg-gray-200'}`} />
      ))}
    </span>
  );
}

/** Card #764: how far a registration is, as a bar and one line. */
export default function HajjProgressCell({ row }: { row: HajjRegistrationListRow }) {
  const translate = useTranslations('hajj.dashboard.progress');
  const locale = useAppLocale();
  const progress = listProgressOf(row);
  const { packageCheckRequestedAt } = row;
  return (
    <span className="flex flex-col gap-1.5">
      <Bar {...progress} />
      <span className={`text-sm ${LINE_TONES[progress.tone]}`}>
        {translate(progress.line, {
          when: packageCheckRequestedAt ? formatDaysAgo(packageCheckRequestedAt, locale) : '',
          count: row.packageReminderCount,
          filled: row.detailsFilled ?? 0,
          total: row.detailsTotal ?? 0,
        })}
      </span>
    </span>
  );
}
