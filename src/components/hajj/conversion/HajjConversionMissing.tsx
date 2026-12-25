'use client';

import { useTranslations } from 'next-intl';

import { missingKeyOf } from '@/lib/services/hajj-dashboard/missing-labels';

import type { HajjMissingDetail } from '@/lib/services/hajj-conversion/conversion-types';

// Card #772: everything that still stops a conversion, in words.

/** Codes that need a sentence of their own instead of the name of a field. */
const EXPLAINED: Record<string, 'status' | 'duplicatePilgrim'> = {
  STATUS_NOT_PACKAGE_BOUGHT: 'status',
  DUPLICATE_PILGRIM: 'duplicatePilgrim',
};

function useMissingLines(missing: HajjMissingDetail[]): string[] {
  const field = useTranslations('hajj.dashboard.missing');
  const translate = useTranslations('hajj.dashboard.conversion');
  const lines = missing.map((item) => {
    const explained = EXPLAINED[item.code];
    const label = explained ? translate(explained) : field(missingKeyOf(item));
    return item.personName ? translate('missingPerson', { label, name: item.personName }) : label;
  });
  return [...new Set(lines)];
}

export default function HajjConversionMissing({ missing }: { missing: HajjMissingDetail[] }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const lines = useMissingLines(missing);
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <p className="font-medium">{translate('missingTitle')}</p>
      <ul className="list-disc ps-5">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
