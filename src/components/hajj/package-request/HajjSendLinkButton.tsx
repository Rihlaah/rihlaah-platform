'use client';

import { useTranslations } from 'next-intl';

import { useHajjPackageLink } from '@/hooks/useHajjPackageLink';

import type { HajjRequestStep } from '@/lib/services/hajj-dashboard/registration-status';

/** Cards #769 and #830: asks one customer for the package or the details, in a mail with a link. */
export default function HajjSendLinkButton({
  registrationId,
  step,
  again = false,
}: {
  registrationId: string;
  step: HajjRequestStep;
  /** The customer was asked this before. */
  again?: boolean;
}) {
  const translate = useTranslations('hajj.dashboard.packageRequest');
  const { status, send } = useHajjPackageLink(registrationId, step);
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={status.state === 'sending'}
        onClick={() => void send()}
        className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-60"
      >
        {translate(`steps.${step}.${again ? 'again' : 'button'}`)}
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
