'use client';

import { useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { useCloseOnOutsideClick } from '@/hooks/useCloseOnOutsideClick';

import type { ExtraFilterOption } from '@/lib/booking-extras/trip-extras-list';

interface ExtraFilterSelectProps {
  options: ExtraFilterOption[];
  value: string | null;
  onChange: (value: string | null) => void;
}

/** Dropdown whose options wrap, so long extra names stay readable (a native select cannot). */
export default function ExtraFilterSelect({ options, value, onChange }: ExtraFilterSelectProps) {
  const translate = useTranslations('pilgrims.extras');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const selected = options.find((option) => option.value === value);

  useCloseOnOutsideClick(containerRef, isOpen, () => setIsOpen(false));

  const choose = (next: string | null) => {
    onChange(next);
    setIsOpen(false);
  };

  return (
    <div
      ref={containerRef}
      className="relative w-56"
      onKeyDown={(event) => event.key === 'Escape' && setIsOpen(false)}
    >
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-label={translate('filterLabel')}
        onClick={() => setIsOpen((open) => !open)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-left focus:ring-2 focus:ring-yellow-400 focus:outline-none"
      >
        <span className="min-w-0 break-words">{selected ? selected.label : 'Extra'}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {isOpen && (
        <FilterOptionList listId={listId} options={options} value={value} onChoose={choose} />
      )}
    </div>
  );
}

interface FilterOptionProps {
  label: string;
  isSelected: boolean;
  onSelect: () => void;
}

function FilterOption({ label, isSelected, onSelect }: FilterOptionProps) {
  return (
    <li role="option" aria-selected={isSelected}>
      <button
        type="button"
        onClick={onSelect}
        className={`w-full px-3 py-2 text-left break-words whitespace-normal hover:bg-yellow-50 ${
          isSelected ? 'bg-yellow-100 font-semibold' : ''
        }`}
      >
        {label}
      </button>
    </li>
  );
}

interface FilterOptionListProps {
  listId: string;
  options: ExtraFilterOption[];
  value: string | null;
  onChoose: (value: string | null) => void;
}

function FilterOptionList({ listId, options, value, onChoose }: FilterOptionListProps) {
  const translate = useTranslations('pilgrims.extras');
  return (
    <ul
      id={listId}
      role="listbox"
      aria-label={translate('filterLabel')}
      className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
    >
      <FilterOption
        label={translate('allExtras')}
        isSelected={!value}
        onSelect={() => onChoose(null)}
      />
      {options.map((option) => (
        <FilterOption
          key={option.value}
          label={option.label}
          isSelected={option.value === value}
          onSelect={() => onChoose(option.value)}
        />
      ))}
    </ul>
  );
}
