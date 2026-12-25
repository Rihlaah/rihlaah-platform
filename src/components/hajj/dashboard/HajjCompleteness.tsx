'use client';

import { useTranslations } from 'next-intl';

import { missingKeyOf } from '@/lib/services/hajj-dashboard/missing-labels';

import type { HajjMissingItem } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

// Card #770: whether a registration is complete, or what it still misses. A long list shows the
// first two and counts the rest; the whole list is on hover.

const SHOWN = 2;

export default function HajjCompleteness({ missing }: { missing: HajjMissingItem[] | null }) {
  const translate = useTranslations('hajj.dashboard.missing');
  if (!missing) {
    return (
      <>
        <span aria-hidden="true">-</span>
        <span className="sr-only">{translate('unknown')}</span>
      </>
    );
  }
  if (missing.length === 0) {
    return <span className="font-medium text-green-700">{translate('complete')}</span>;
  }
  const labels = [...new Set(missing.map((item) => translate(missingKeyOf(item))))];
  const separator = `${translate('separator')} `;
  const rest = labels.length - SHOWN;
  const short = labels.slice(0, SHOWN).join(separator);
  return (
    <span className="text-amber-800" title={labels.join(separator)}>
      {rest > 0 ? `${short} +${rest}` : short}
    </span>
  );
}
