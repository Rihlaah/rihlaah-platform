'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Trash2 } from 'lucide-react';

import HajjDialog, { DIALOG_CANCEL } from '@/components/hajj/dialog/HajjDialog';
import { useHajjPotentialRequests } from '@/hooks/useHajjPotentialRequests';

interface HajjPotentialDeleteProps {
  potentialId: string;
  onDeleted: () => void;
}

function useDeletion({ potentialId, onDeleted }: HajjPotentialDeleteProps) {
  const { send, refreshList } = useHajjPotentialRequests(potentialId);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirm = async () => {
    setBusy(true);
    const result = await send('DELETE');
    if (!result?.ok) {
      setFailed(true);
      setBusy(false);
      return;
    }
    onDeleted();
    await refreshList();
  };
  return { confirm, busy, failed };
}

function ConfirmDialog(props: HajjPotentialDeleteProps & { onClose: () => void }) {
  const translate = useTranslations('hajj.dashboard.potentials.remove');
  const { confirm, busy, failed } = useDeletion(props);
  return (
    <HajjDialog
      icon={Trash2}
      tone="amber"
      title={translate('title')}
      onClose={props.onClose}
      isBusy={busy}
      footer={
        <>
          <button type="button" disabled={busy} onClick={props.onClose} className={DIALOG_CANCEL}>
            {translate('cancel')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void confirm()}
            className="rounded-lg bg-red-700 px-5 py-2.5 font-medium text-white hover:bg-red-800 disabled:opacity-50"
          >
            {translate('confirm')}
          </button>
        </>
      }
    >
      <p className="text-gray-700">{translate('text')}</p>
      {failed && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {translate('failed')}
        </p>
      )}
    </HajjDialog>
  );
}

/** Card #860: removes a potential with its comments, after a confirmation. */
export default function HajjPotentialDelete(props: HajjPotentialDeleteProps) {
  const translate = useTranslations('hajj.dashboard.potentials.remove');
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg border border-red-300 px-4 py-2 font-medium text-red-700 hover:bg-red-50"
      >
        {translate('button')}
      </button>
      {open && <ConfirmDialog {...props} onClose={() => setOpen(false)} />}
    </>
  );
}
