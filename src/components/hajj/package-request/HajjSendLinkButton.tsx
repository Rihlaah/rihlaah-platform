'use client';

import { useTranslations } from 'next-intl';

import { DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';
import { useHajjPackageLink } from '@/hooks/useHajjPackageLink';

import type { HajjRequestStep } from '@/lib/services/hajj-dashboard/registration-status';

/** Cards #769 and #830: asks one customer for the package or the details, in a mail with a link. */
export default function HajjSendLinkButton({
  registrationId,
  step,
  variant = 'button',
}: {
  registrationId: string;
  step: HajjRequestStep;
  /** Whether the customer was asked before, or handed in too little (card #764). */
  variant?: 'button' | 'again' | 'missing';
}) {
  const translate = useTranslations('hajj.dashboard.packageRequest');
  const { status, send } = useHajjPackageLink(registrationId, step);
  const label =
    step === 'details'
      ? translate(`steps.details.${variant}`)
      : translate(`steps.package_check.${variant === 'button' ? 'button' : 'again'}`);
  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        disabled={status.state === 'sending'}
        onClick={() => void send()}
        className={DIALOG_CONFIRM}
      >
        {label}
      </button>
      {status.state === 'sent' && (
        <p role="status" className="text-sm font-medium text-green-700">
          {translate('sent')}
        </p>
      )}
      {status.state === 'failed' && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {status.message}
        </p>
      )}
    </div>
  );
}
