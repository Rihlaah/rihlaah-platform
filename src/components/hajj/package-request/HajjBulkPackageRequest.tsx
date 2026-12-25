'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import StandardModal from '@/components/modals/StandardModal';
import { useHajjBulkPackageRequest } from '@/hooks/useHajjBulkPackageRequest';

import HajjBulkProgress from './HajjBulkProgress';

/** Card #769: the button of the list and its dialog. It cannot be closed while it sends. */
export default function HajjBulkPackageRequest({ seasonSlug }: { seasonSlug: string }) {
  const translate = useTranslations('hajj.dashboard.packageRequest');
  const [open, setOpen] = useState(false);
  const { state, count, send } = useHajjBulkPackageRequest(seasonSlug);
  const sending = state.step === 'sending';
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          void count();
        }}
        className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
      >
        {translate('button')}
      </button>
      <StandardModal
        isOpen={open}
        title={translate('title')}
        onClose={() => setOpen(sending)}
        closeButtonText={translate('close')}
        showCloseButton={!sending}
        showCloseX={false}
        maxWidth="md"
      >
        <HajjBulkProgress state={state} onSend={() => void send()} />
      </StandardModal>
    </>
  );
}
