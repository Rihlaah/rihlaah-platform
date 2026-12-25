'use client';

import { useTranslations } from 'next-intl';

import LocalDateTime from '@/components/time-zone/LocalDateTime';

import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';
import type { ReactNode } from 'react';

// Card #830: the two columns of the list that say how far a registration is.

const EMPTY = '-';

function Lines({ children }: { children: ReactNode }) {
  return <span className="flex flex-col items-center gap-0.5">{children}</span>;
}

/** When something was asked, and how often the customer was reminded of it. */
function Asked({ at, reminders }: { at: string; reminders: number }) {
  const translate = useTranslations('hajj.dashboard.steps');
  return (
    <>
      <LocalDateTime value={at} />
      {reminders > 0 && (
        <span className="text-xs text-gray-600">
          {translate('reminders', { count: reminders })}
        </span>
      )}
    </>
  );
}

/** Step 1: the package, when it was reported and for how many persons. */
export function HajjPackageCell({ row }: { row: HajjRegistrationListRow }) {
  const translate = useTranslations('hajj.dashboard.steps');
  if (row.packageReportedAt && row.status !== 'no_package') {
    return (
      <Lines>
        <span className="font-medium">{row.packageName ?? EMPTY}</span>
        {row.reportedPersonCount !== null && (
          <span>{translate('persons', { count: row.reportedPersonCount })}</span>
        )}
        <LocalDateTime value={row.packageReportedAt} />
      </Lines>
    );
  }
  if (row.status !== 'new' || !row.packageCheckRequestedAt) {
    return EMPTY;
  }
  return (
    <Lines>
      <span>{translate('state.requested')}</span>
      <Asked at={row.packageCheckRequestedAt} reminders={row.packageReminderCount} />
    </Lines>
  );
}

export function HajjMismatchBadge() {
  const translate = useTranslations('hajj.dashboard.steps');
  return (
    <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
      {translate('mismatch')}
    </span>
  );
}

/** Step 2: asked, handed in or complete. */
export function HajjDetailsCell({ row }: { row: HajjRegistrationListRow }) {
  const translate = useTranslations('hajj.dashboard.steps');
  if (!row.detailsState) {
    return EMPTY;
  }
  return (
    <Lines>
      <span>{translate(`state.${row.detailsState}`)}</span>
      {row.detailsState === 'requested' && row.detailsRequestedAt && (
        <Asked at={row.detailsRequestedAt} reminders={row.detailsReminderCount} />
      )}
      {row.detailsState === 'submitted' && row.detailsSubmittedAt && (
        <LocalDateTime value={row.detailsSubmittedAt} />
      )}
      {row.personCountMismatch && <HajjMismatchBadge />}
    </Lines>
  );
}
