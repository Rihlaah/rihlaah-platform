'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { ArrowRight } from 'lucide-react';

import { quotesDocumentNumber } from '@/lib/observability/posthog/posthog-mask';
import HajjDialog, { DIALOG_CANCEL, DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';
import { HajjPackageQuestion } from '@/components/hajj/registration-add/HajjAddRegistrationForm';

import type { HajjPotentialMove } from '@/hooks/useHajjPotentialMove';

function MoveDialog({ move, onClose }: { move: HajjPotentialMove; onClose: () => void }) {
  const translate = useTranslations('hajj.dashboard.potentials.move');
  const [askPackage, setAskPackage] = useState(false);
  const confirm = async () => {
    await move.move(askPackage);
    onClose();
  };
  return (
    <HajjDialog
      icon={ArrowRight}
      title={translate('title')}
      subtitle={translate('intro')}
      onClose={onClose}
      isBusy={move.moving}
      footer={
        <>
          <button type="button" disabled={move.moving} onClick={onClose} className={DIALOG_CANCEL}>
            {translate('cancel')}
          </button>
          <button
            type="button"
            disabled={move.moving}
            onClick={() => void confirm()}
            className={DIALOG_CONFIRM}
          >
            {translate('confirm')}
          </button>
        </>
      }
    >
      <HajjPackageQuestion checked={askPackage} onChange={setAskPackage} />
    </HajjDialog>
  );
}

/** Card #860: the button, its question and why the move was refused. */
export default function HajjPotentialMoveButton({ move }: { move: HajjPotentialMove }) {
  const translate = useTranslations('hajj.dashboard.potentials.move');
  const [open, setOpen] = useState(false);
  const message = move.refusal?.message;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={DIALOG_CONFIRM}>
        {translate('button')}
      </button>
      {open && <MoveDialog move={move} onClose={() => setOpen(false)} />}
      {message && (
        <p
          role="alert"
          className="w-full text-sm font-medium text-red-700"
          data-ph-mask={quotesDocumentNumber(message) || undefined}
        >
          {message}
        </p>
      )}
    </>
  );
}
