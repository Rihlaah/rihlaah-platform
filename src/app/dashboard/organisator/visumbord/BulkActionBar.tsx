'use client';

import { useVisaText } from '@/hooks/useVisaText';

interface BulkActionBarProps {
  count: number;
  onRequest: () => void;
  onCancel: () => void;
}

/** Shown while cards of a trip are selected: bulk "Zet op aangevraagd". */
export default function BulkActionBar({ count, onRequest, onCancel }: BulkActionBarProps) {
  const { translate } = useVisaText();
  return (
    <div
      role="region"
      aria-label={translate('bulk.label')}
      className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-yellow-200 bg-yellow-50 px-4 py-2 text-sm"
    >
      <span className="font-medium text-gray-900">{translate('bulk.selected', { count })}</span>
      <button
        type="button"
        onClick={onRequest}
        className="rounded-lg bg-yellow-400 px-3 py-1.5 font-medium text-gray-900 hover:bg-yellow-500"
      >
        {translate('bulk.request')}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="rounded-lg px-3 py-1.5 font-medium text-gray-700 hover:bg-yellow-100"
      >
        {translate('bulk.cancel')}
      </button>
    </div>
  );
}
