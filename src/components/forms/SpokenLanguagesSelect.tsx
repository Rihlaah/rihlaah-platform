'use client';

import { useState } from 'react';

import { Check, ChevronDown } from 'lucide-react';

import { mainSpokenLanguageName, spokenLanguageLabel } from '@/lib/spoken-languages';

const TEXT = {
  emptyDefault: 'Selecteer talen',
  main: 'Hoofdtaal',
  chosenCount: 'talen gekozen',
} as const;

interface SpokenLanguagesSelectProps {
  id: string;
  /** Codes on offer, in display order. */
  options: readonly string[];
  /** Chosen codes in click order; the first one is the main language. */
  value: string[];
  onChange: (value: string[]) => void;
  /** Shown while nothing is chosen, for example "Alle talen". */
  emptyLabel?: string;
  /** Marks the group invalid for assistive technology. */
  invalid?: boolean;
  /** Hide the "Hoofdtaal" hint (settings lists have no main language). */
  hideMain?: boolean;
}

function toggleCode(value: string[], code: string): string[] {
  return value.includes(code) ? value.filter((chosen) => chosen !== code) : [...value, code];
}

function summaryText(value: string[], emptyLabel: string): string {
  if (value.length === 0) {
    return emptyLabel;
  }
  if (value.length === 1) {
    return spokenLanguageLabel(value[0]);
  }
  return `${value.length} ${TEXT.chosenCount}`;
}

interface OptionsPanelProps {
  id: string;
  triggerId: string;
  options: readonly string[];
  value: string[];
  onChange: (value: string[]) => void;
}

function OptionsPanel({ id, triggerId, options, value, onChange }: OptionsPanelProps) {
  return (
    <div
      id={id}
      role="group"
      aria-labelledby={triggerId}
      className="mt-2 max-h-60 w-full overflow-auto rounded-lg border border-gray-300 bg-white py-1 shadow-lg"
    >
      {options.map((code) => (
        <label
          key={code}
          className="flex cursor-pointer items-center gap-2 px-4 py-2 hover:bg-gray-50"
        >
          <input
            type="checkbox"
            value={code}
            checked={value.includes(code)}
            onChange={() => onChange(toggleCode(value, code))}
            className="h-4 w-4 accent-yellow-500"
          />
          <span className="text-gray-700">{spokenLanguageLabel(code)}</span>
          {value.includes(code) && <Check className="ml-auto h-4 w-4 text-yellow-600" />}
        </label>
      ))}
    </div>
  );
}

export default function SpokenLanguagesSelect({
  id,
  options,
  value,
  onChange,
  emptyLabel = TEXT.emptyDefault,
  invalid = false,
  hideMain = false,
}: SpokenLanguagesSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = `${id}-panel`;
  const main = hideMain ? null : mainSpokenLanguageName(value);
  const borderClass = invalid ? 'border-red-500' : 'border-gray-300';

  return (
    <div className="relative" data-testid={id}>
      <button
        id={id}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((open) => !open)}
        className={`flex w-full items-center justify-between rounded-lg border bg-white px-4 py-2 text-left focus:ring-2 focus:ring-yellow-400 focus:outline-none ${borderClass}`}
      >
        <span className="truncate text-gray-700">{summaryText(value, emptyLabel)}</span>
        <ChevronDown
          className={`ml-2 h-4 w-4 shrink-0 text-gray-500 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {main && (
        <p className="mt-1 text-sm text-gray-600" data-testid={`${id}-main`}>
          {TEXT.main}: {main}
        </p>
      )}
      {isOpen && (
        <OptionsPanel
          id={panelId}
          triggerId={id}
          options={options}
          value={value}
          onChange={onChange}
        />
      )}
    </div>
  );
}
