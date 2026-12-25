'use client';

import { useTranslations } from 'next-intl';

import { useHajjPackageLink } from '@/hooks/useHajjPackageLink';

/** Card #769: mails one registration its personal link. */
export default function HajjSendLinkButton({
  registrationId,
  label,
}: {
  registrationId: string;
  label: string;
}) {
  const translate = useTranslations('hajj.dashboard.packageRequest');
  const { status, send } = useHajjPackageLink(registrationId);
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={status.state === 'sending'}
        onClick={() => void send()}
        className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-60"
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
