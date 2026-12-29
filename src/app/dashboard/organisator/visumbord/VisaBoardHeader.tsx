'use client';

import { Search } from 'lucide-react';

import { useVisaText } from '@/hooks/useVisaText';

interface VisaBoardHeaderProps {
  search: string;
  onSearchChange: (value: string) => void;
  attentionOnly: boolean;
  onAttentionOnlyChange: (value: boolean) => void;
}

function AttentionToggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  const { translate } = useVisaText();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center gap-3 text-sm font-medium text-gray-900"
    >
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-yellow-400' : 'bg-gray-300'
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-4 rtl:-translate-x-4' : 'translate-x-0.5 rtl:-translate-x-0.5'
          }`}
        />
      </span>
      {translate('attentionOnly')}
    </button>
  );
}

export default function VisaBoardHeader({
  search,
  onSearchChange,
  attentionOnly,
  onAttentionOnlyChange,
}: VisaBoardHeaderProps) {
  const { translate } = useVisaText();
  return (
    <div className="mb-6 flex flex-col gap-4 rounded-xl bg-white p-6 shadow-sm lg:flex-row lg:items-center lg:justify-between">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-bold text-gray-900">{translate('title')}</h1>
        <p className="mt-2 text-sm text-gray-600">{translate('intro')}</p>
      </div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <label className="relative block">
          <span className="sr-only">{translate('searchLabel')}</span>
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={translate('searchPlaceholder')}
            className="w-full rounded-lg border border-gray-300 py-2 ps-9 pe-3 text-sm focus:ring-2 focus:ring-yellow-400 focus:outline-none sm:w-64"
          />
        </label>
        <AttentionToggle checked={attentionOnly} onChange={onAttentionOnlyChange} />
      </div>
    </div>
  );
}
