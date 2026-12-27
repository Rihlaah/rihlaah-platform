'use client';

import { useTranslations } from 'next-intl';

import { CircleAlert, CircleCheck } from 'lucide-react';

import HajjDialog, { DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';
import HajjDialogList from '@/components/hajj/dialog/HajjDialogList';

import HajjSkipReasonText from './HajjSkipReasonText';

import type { HajjBulkRequestLine } from '@/lib/services/hajj-package-request/bulk-request';

interface HajjRequestResultProps {
  title: string;
  results: HajjBulkRequestLine[];
  error: string | null;
  onClose: () => void;
}

function useLines(results: HajjBulkRequestLine[]) {
  const translate = useTranslations('hajj.dashboard.packageRequest');
  const nameOf = (line: HajjBulkRequestLine) => line.name || translate('unknown');
  const withOutcome = (outcome: HajjBulkRequestLine['outcome']) =>
    results.filter((line) => line.outcome === outcome);
  return {
    sent: withOutcome('sent').map((line) => ({
      id: line.id,
      name: nameOf(line),
      note: <bdi>{line.registrationNumber}</bdi>,
    })),
    failed: withOutcome('failed').map((line) => ({
      id: line.id,
      name: nameOf(line),
      note: translate('mailFailed'),
    })),
    skipped: withOutcome('skipped').map((line) => ({
      id: line.id,
      name: nameOf(line),
      note: <HajjSkipReasonText reason={line.reason ?? 'not_found'} askedAt={line.askedAt} />,
    })),
  };
}

/** Card #764: what was sent, what failed and who was left out after all. */
export default function HajjRequestResult(props: HajjRequestResultProps) {
  const { title, results, error, onClose } = props;
  const translate = useTranslations('hajj.dashboard.packageRequest');
  const { sent, failed, skipped } = useLines(results);
  const isAllWell = !error && failed.length === 0 && sent.length > 0;
  return (
    <HajjDialog
      icon={isAllWell ? CircleCheck : CircleAlert}
      tone={isAllWell ? 'green' : 'amber'}
      title={translate('doneTitle', { count: sent.length })}
      subtitle={title}
      onClose={onClose}
      footer={
        <button type="button" className={DIALOG_CONFIRM} onClick={onClose}>
          {translate('close')}
        </button>
      }
    >
      {error && (
        <p role="alert" className="font-medium text-red-700">
          {error}
        </p>
      )}
      {sent.length > 0 && <HajjDialogList title={translate('sentTo')} lines={sent} />}
      {failed.length > 0 && (
        <HajjDialogList title={translate('failedCount', { count: failed.length })} lines={failed} />
      )}
      {skipped.length > 0 && (
        <HajjDialogList
          isMuted
          title={translate('skipped', { count: skipped.length })}
          lines={skipped}
        />
      )}
    </HajjDialog>
  );
}
