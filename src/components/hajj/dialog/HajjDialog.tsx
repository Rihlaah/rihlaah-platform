'use client';

import { type ReactNode, useEffect, useId, useRef } from 'react';
import { useTranslations } from 'next-intl';

import { type LucideIcon, X } from 'lucide-react';

// Card #764: the frame every dialog of the Hajj dashboard shares: an icon tile, a title with one
// line under it, the content and a grey footer with the buttons.

const TONES = {
  yellow: 'bg-yellow-100 text-yellow-800',
  green: 'bg-green-100 text-green-800',
  amber: 'bg-amber-100 text-amber-800',
};

export const DIALOG_CANCEL =
  'rounded-lg border border-gray-300 bg-white px-5 py-2.5 font-medium text-gray-900 hover:bg-gray-50 disabled:opacity-50';
export const DIALOG_CONFIRM =
  'rounded-lg bg-yellow-400 px-5 py-2.5 text-center font-medium text-on-brand hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50';

interface HajjDialogProps {
  icon: LucideIcon;
  tone?: keyof typeof TONES;
  title: string;
  subtitle?: ReactNode;
  /** The subtitle names a person: hidden in session replays. */
  isSubtitlePersonal?: boolean;
  footer: ReactNode;
  children?: ReactNode;
  onClose: () => void;
  /** Work is going on: the dialog stays open until it is done. */
  isBusy?: boolean;
}

function useDialogKeys(onClose: () => void, isBusy: boolean) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    panel.current?.focus();
    return () => {
      if (opener instanceof HTMLElement) {
        opener.focus();
      }
    };
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isBusy) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, isBusy]);
  return panel;
}

function DialogHeading(props: HajjDialogProps & { titleId: string }) {
  const { icon: Icon, tone = 'yellow', title, subtitle, onClose, isBusy, titleId } = props;
  const translate = useTranslations('common.actions');
  return (
    <div className="flex items-start gap-4">
      <span className={`shrink-0 rounded-xl p-3 ${TONES[tone]}`} aria-hidden="true">
        <Icon className="h-6 w-6" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id={titleId} className="text-xl font-bold text-gray-900">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-1 text-gray-600" data-ph-mask={props.isSubtitlePersonal || undefined}>
            {subtitle}
          </p>
        )}
      </div>
      {!isBusy && (
        <button
          type="button"
          onClick={onClose}
          aria-label={translate('close')}
          className="shrink-0 rounded-md p-1 text-gray-600 hover:text-gray-900"
        >
          <X className="h-6 w-6" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export default function HajjDialog(props: HajjDialogProps) {
  const { footer, children, onClose, isBusy = false } = props;
  const titleId = useId();
  const panel = useDialogKeys(onClose, isBusy);
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-gray-900/40">
      <div
        className="flex min-h-full items-center justify-center p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isBusy) {
            onClose();
          }
        }}
      >
        <div
          ref={panel}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="w-full max-w-xl min-w-0 overflow-hidden rounded-2xl bg-white text-start break-words shadow-xl outline-none"
        >
          <div className="flex flex-col gap-5 p-6">
            <DialogHeading {...props} titleId={titleId} />
            {children}
          </div>
          <div className="flex flex-wrap justify-end gap-3 border-t border-gray-100 bg-gray-50 px-6 py-4">
            {footer}
          </div>
        </div>
      </div>
    </div>
  );
}
