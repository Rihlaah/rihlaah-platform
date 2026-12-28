'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import StandardModal from '@/components/modals/StandardModal';

const REASON_MAX_LENGTH = 500;

export interface HajjStatusReasonDialogProps {
  title: string;
  requiresReason: boolean;
  sending: boolean;
  error: string | null;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}

function DialogButtons({
  error,
  blocked,
  onClose,
}: {
  error: string | null;
  blocked: boolean;
  onClose: () => void;
}) {
  const translate = useTranslations('hajj.dashboard.actions');
  return (
    <>
      {error && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50"
        >
          {translate('back')}
        </button>
        <button
          type="submit"
          disabled={blocked}
          className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-60"
        >
          {translate('confirm')}
        </button>
      </div>
    </>
  );
}

/** Confirms a status action, with its reason (card #770). */
export default function HajjStatusReasonDialog({
  title,
  requiresReason,
  sending,
  error,
  onConfirm,
  onClose,
}: HajjStatusReasonDialogProps) {
  const translate = useTranslations('hajj.dashboard.actions');
  const [reason, setReason] = useState('');
  const id = useId();
  const incomplete = requiresReason && reason.trim() === '';
  return (
    <StandardModal isOpen title={title} onClose={onClose} showCloseButton={false} maxWidth="md">
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          onConfirm(reason.trim());
        }}
      >
        <label htmlFor={id} className="text-sm font-medium text-gray-700">
          {translate(requiresReason ? 'reason' : 'reasonOptional')}
        </label>
        <textarea
          id={id}
          dir="auto"
          rows={3}
          maxLength={REASON_MAX_LENGTH}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900"
          {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}
        />
        <DialogButtons error={error} blocked={incomplete || sending} onClose={onClose} />
      </form>
    </StandardModal>
  );
}
