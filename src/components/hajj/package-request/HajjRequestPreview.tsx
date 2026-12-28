'use client';

import { useTranslations } from 'next-intl';

import { askedAtOf, type HajjRequestSplit } from '@/lib/services/hajj-package-request/bulk-request';
import HajjDialogList from '@/components/hajj/dialog/HajjDialogList';
import { useLocalDay } from '@/hooks/useLocalDay';

import HajjSkipReasonText from './HajjSkipReasonText';

import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';
import type { HajjRequestStep } from '@/lib/services/hajj-dashboard/registration-status';

interface HajjRequestPreviewProps {
  step: HajjRequestStep;
  split: HajjRequestSplit<HajjRegistrationListRow>;
  includeAsked: boolean;
  onIncludeAsked: (include: boolean) => void;
  isBusy: boolean;
}

const lineOf = (row: HajjRegistrationListRow) => ({
  id: row.id,
  name: row.name,
  note: <bdi>{row.registrationNumber}</bdi>,
});

/** "2 al gevraagd op 26-12-2026": one day when they were all asked on it. */
function useAskedTitle(rows: HajjRegistrationListRow[], step: HajjRequestStep): string {
  const translate = useTranslations('hajj.dashboard.packageRequest');
  const dayOf = useLocalDay();
  const days = new Set(rows.map((row) => dayOf(askedAtOf(row, step))));
  const [date] = days;
  return days.size === 1 && date
    ? translate('askedOn', { count: rows.length, date })
    : translate('askedBefore', { count: rows.length });
}

function AskedBefore({ rows, step }: { rows: HajjRegistrationListRow[]; step: HajjRequestStep }) {
  const title = useAskedTitle(rows, step);
  const lines = rows.map((row) => ({
    id: row.id,
    name: row.name,
    note: <HajjSkipReasonText reason="already_asked" askedAt={askedAtOf(row, step)} />,
  }));
  return <HajjDialogList isMuted title={title} lines={lines} />;
}

/** Card #764: who gets the mail, who was asked before and who is left out. */
export default function HajjRequestPreview(props: HajjRequestPreviewProps) {
  const { step, split, includeAsked, onIncludeAsked, isBusy } = props;
  const translate = useTranslations('hajj.dashboard.packageRequest');
  const asked = split.skipped.filter(({ reason }) => reason === 'already_asked');
  const others = split.skipped.filter(({ reason }) => reason !== 'already_asked');
  return (
    <>
      <HajjDialogList
        title={translate('recipients', { count: split.recipients.length })}
        lines={split.recipients.map(lineOf)}
      />
      {asked.length > 0 && <AskedBefore rows={asked.map(({ row }) => row)} step={step} />}
      {(asked.length > 0 || includeAsked) && (
        <label className="flex items-center gap-2 text-gray-900">
          <input
            type="checkbox"
            className="h-4 w-4 accent-yellow-500"
            checked={includeAsked}
            disabled={isBusy}
            onChange={(event) => onIncludeAsked(event.target.checked)}
          />
          {translate('askAgain')}
        </label>
      )}
      {others.length > 0 && (
        <HajjDialogList
          isMuted
          title={translate('skipped', { count: others.length })}
          lines={others.map(({ row, reason }) => ({
            id: row.id,
            name: row.name,
            note: <HajjSkipReasonText reason={reason} />,
          }))}
        />
      )}
    </>
  );
}
