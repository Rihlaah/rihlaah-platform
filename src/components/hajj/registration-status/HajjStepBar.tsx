'use client';

import { useTranslations } from 'next-intl';

import { PROGRESS_STEPS } from '@/lib/services/hajj-dashboard/list-progress';

const STEPS = ['registered', 'package', 'details', 'converted'] as const;

/** Card #764: the four steps of a registration; `isClosed` shows them in grey. */
export default function HajjStepBar({ done, isClosed }: { done: number; isClosed: boolean }) {
  const translate = useTranslations('hajj.dashboard');
  const filled = isClosed ? 'bg-gray-400' : 'bg-yellow-400';
  return (
    <div role="group" aria-label={translate('next.steps')}>
      <p className="sr-only">{translate('progress.bar', { done, total: PROGRESS_STEPS })}</p>
      <ol className="grid grid-cols-4 gap-2 sm:gap-4">
        {STEPS.map((step, index) => {
          const isDone = index < done;
          return (
            <li key={step} className="min-w-0">
              <span
                aria-hidden="true"
                className={`block h-2 rounded-full ${isDone ? filled : 'bg-gray-200'}`}
              />
              <span
                className={`mt-2 block text-sm break-words sm:text-base ${isDone ? 'font-bold text-gray-900' : 'text-gray-600'}`}
              >
                {translate(`next.step.${step}`)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
