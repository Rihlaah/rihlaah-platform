import { useTranslations } from 'next-intl';

import { useLeftToRight } from '@/hooks/useMoney';

import type { AdminGrantSummary } from '@/lib/types';

interface AdminGrantBadgeProps {
  adminGrant: AdminGrantSummary;
  onEndActAs: () => void;
}

export default function AdminGrantBadge({ adminGrant, onEndActAs }: AdminGrantBadgeProps) {
  const translate = useTranslations('navigation.adminGrant');
  const isolate = useLeftToRight();
  return (
    <span
      title={translate('hint')}
      className="inline-flex items-center gap-2 rounded-full bg-gray-100 py-1 ps-3 pe-1 text-xs font-medium text-gray-700"
    >
      <span>{translate('label', { company: isolate(adminGrant.companyName) })}</span>
      <button
        type="button"
        onClick={onEndActAs}
        className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-gray-800 hover:bg-gray-200"
      >
        {translate('end')}
      </button>
    </span>
  );
}
