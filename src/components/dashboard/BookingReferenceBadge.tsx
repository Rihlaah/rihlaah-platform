'use client';

import { useTranslations } from 'next-intl';

export default function BookingReferenceBadge({ reference }: { reference?: string | null }) {
  const translate = useTranslations('pilgrims.detail');
  const trimmedReference = reference?.trim();
  if (!trimmedReference) {
    return null;
  }

  return (
    <span
      className="inline-flex max-w-[12rem] items-center gap-1.5 rounded-md bg-gray-100 px-2 py-0.5 text-sm text-gray-600"
      title={translate('referenceTitle', { reference: trimmedReference })}
    >
      <span className="text-xs font-medium tracking-wide text-gray-500 uppercase">
        {translate('referenceShort')}
      </span>
      <span className="truncate font-mono tabular-nums">{trimmedReference}</span>
    </span>
  );
}
