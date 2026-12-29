'use client';

import { toast } from 'sonner';

import { ErrorToast } from '@/components/ui/ErrorToast';
import { SuccessToast } from '@/components/ui/SuccessToast';
import { useVisaText } from '@/hooks/useVisaText';

export const UNDO_TOAST_DURATION_MS = 5000;
const STATUS_TOAST_DURATION_MS = 4000;

interface UndoToastProps {
  message: string;
  onUndo: () => void;
}

/** White card with a message and an "Ongedaan maken" button (Toaster is unstyled). */
export function UndoToast({ message, onUndo }: UndoToastProps) {
  const { translate } = useVisaText();
  return (
    <div
      role="status"
      className="mx-auto flex w-[90vw] max-w-xl items-center justify-between gap-4 rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-xl"
    >
      {/* The message names the pilgrim. */}
      <span className="text-sm text-gray-800" data-ph-mask>
        {message}
      </span>
      <button
        type="button"
        onClick={onUndo}
        className="shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold text-yellow-700 hover:bg-yellow-50"
      >
        {translate('toast.undo')}
      </button>
    </div>
  );
}

export function showUndoToast(message: string, onUndo: () => void): void {
  toast.custom(
    (toastId) => (
      <UndoToast
        message={message}
        onUndo={() => {
          toast.dismiss(toastId);
          onUndo();
        }}
      />
    ),
    { duration: UNDO_TOAST_DURATION_MS },
  );
}

export function showVisaErrorToast(message: string, isPersonal?: boolean): void {
  toast.custom(() => <ErrorToast message={message} isPersonal={isPersonal} />, {
    duration: STATUS_TOAST_DURATION_MS,
  });
}

export function showVisaSuccessToast(message: string): void {
  toast.custom(() => <SuccessToast message={message} />, { duration: STATUS_TOAST_DURATION_MS });
}
