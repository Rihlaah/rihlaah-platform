'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import StandardModal from '@/components/modals/StandardModal';
import { useHajjBulkPackageRequest } from '@/hooks/useHajjBulkPackageRequest';

import HajjBulkProgress from './HajjBulkProgress';

import type { HajjRequestStep } from '@/lib/services/hajj-dashboard/registration-status';

/** Cards #769 and #830: the button of one step and its dialog, open for as long as it sends. */
export default function HajjBulkPackageRequest({
  seasonSlug,
  step,
}: {
  seasonSlug: string;
  step: HajjRequestStep;
}) {
  const translate = useTranslations('hajj.dashboard.packageRequest');
  const [open, setOpen] = useState(false);
  const { state, count, send } = useHajjBulkPackageRequest(seasonSlug, step);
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
        {translate(`steps.${step}.button`)}
      </button>
      <StandardModal
        isOpen={open}
        title={translate(`steps.${step}.button`)}
        onClose={() => setOpen(sending)}
        closeButtonText={translate('close')}
        showCloseButton={!sending}
        showCloseX={false}
        maxWidth="md"
      >
        <HajjBulkProgress requestStep={step} state={state} onSend={() => void send()} />
      </StandardModal>
    </>
  );
}
