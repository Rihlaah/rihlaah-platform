'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Mail } from 'lucide-react';

import { splitRecipients } from '@/lib/services/hajj-package-request/bulk-request';
import HajjDialog, { DIALOG_CANCEL, DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';
import { useHajjBulkRequest } from '@/hooks/useHajjBulkRequest';

import HajjRequestPreview from './HajjRequestPreview';
import HajjRequestResult from './HajjRequestResult';

import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';
import type { HajjRequestStep } from '@/lib/services/hajj-dashboard/registration-status';

interface HajjRequestDialogProps {
  step: HajjRequestStep;
  rows: HajjRegistrationListRow[];
  onSent: () => void;
  onClose: () => void;
}

/** Card #764: who gets a mail and who does not, then the sending, then what was sent. */
export default function HajjRequestDialog({ step, rows, onSent, onClose }: HajjRequestDialogProps) {
  const translate = useTranslations('hajj.dashboard.packageRequest');
  // Sending refreshes the list behind the dialog; what is asked here stays what was picked.
  const [picked] = useState(rows);
  const [includeAsked, setIncludeAsked] = useState(false);
  const { state, send } = useHajjBulkRequest(onSent);
  const split = splitRecipients(picked, { step, includeAsked });
  const title = translate(`steps.${step}.button`);
  if (state.phase === 'done') {
    return <HajjRequestResult title={title} {...state} onClose={onClose} />;
  }
  const isBusy = state.phase === 'sending';
  const ids = split.recipients.map((row) => row.id);
  return (
    <HajjDialog
      icon={Mail}
      title={title}
      subtitle={translate(`steps.${step}.intro`)}
      onClose={onClose}
      isBusy={isBusy}
      footer={
        <>
          <button type="button" className={DIALOG_CANCEL} onClick={onClose} disabled={isBusy}>
            {translate('cancel')}
          </button>
          <button
            type="button"
            className={DIALOG_CONFIRM}
            disabled={isBusy || ids.length === 0}
            onClick={() => void send({ step, ids, includeAsked })}
          >
            {translate('sendCount', { count: ids.length })}
          </button>
        </>
      }
    >
      <HajjRequestPreview
        step={step}
        split={split}
        includeAsked={includeAsked}
        onIncludeAsked={setIncludeAsked}
        isBusy={isBusy}
      />
      {state.phase === 'sending' && (
        <p role="status" className="text-gray-700">
          {translate('progress', { done: state.done, count: state.count })}
        </p>
      )}
    </HajjDialog>
  );
}
