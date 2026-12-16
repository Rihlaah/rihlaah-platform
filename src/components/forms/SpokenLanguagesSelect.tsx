'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Check, ChevronDown } from 'lucide-react';

import {
  mainSpokenLanguageName,
  spokenLanguageLabel,
  type SpokenLanguageNameOf,
} from '@/lib/spoken-languages';
import { useSpokenLanguageNames } from '@/hooks/useSpokenLanguageNames';

interface SpokenLanguagesSelectProps {
  id: string;
  /** Codes on offer, in display order. */
  options: readonly string[];
  /** Chosen codes in click order; the first one is the main language. */
  value: string[];
  onChange: (value: string[]) => void;
  /** Shown while nothing is chosen, for example "Alle talen". Defaults to "Selecteer talen". */
  emptyLabel?: string;
  /** Marks the group invalid for assistive technology. */
  invalid?: boolean;
  /** Hide the main-language hint (settings lists have no main language). */
  hideMain?: boolean;
}

function toggleCode(value: string[], code: string): string[] {
  return value.includes(code) ? value.filter((chosen) => chosen !== code) : [...value, code];
}

interface SummaryInput {
  value: string[];
  emptyLabel: string;
  nameOf: SpokenLanguageNameOf;
  countText: (count: number) => string;
}

function summaryText({ value, emptyLabel, nameOf, countText }: SummaryInput): string {
  if (value.length === 0) {
    return emptyLabel;
  }
  if (value.length === 1) {
    return spokenLanguageLabel(value[0], nameOf);
  }
  return countText(value.length);
}

interface OptionsPanelProps {
  id: string;
  options: readonly string[];
  value: string[];
  onChange: (value: string[]) => void;
}

function OptionsPanel({ id, options, value, onChange }: OptionsPanelProps) {
  const translate = useTranslations('pilgrims.spokenLanguages');
  const nameOf = useSpokenLanguageNames();
  return (
    <div
      id={id}
      role="group"
      aria-label={translate('select.groupLabel')}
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
          <bdi className="text-gray-700">{spokenLanguageLabel(code, nameOf)}</bdi>
          {value.includes(code) && <Check className="ms-auto h-4 w-4 text-yellow-600" />}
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
  emptyLabel,
  invalid = false,
  hideMain = false,
}: SpokenLanguagesSelectProps) {
  const translate = useTranslations('pilgrims.spokenLanguages');
  const nameOf = useSpokenLanguageNames();
  const [isOpen, setIsOpen] = useState(false);
  const panelId = `${id}-panel`;
  const main = hideMain ? null : mainSpokenLanguageName(value, nameOf);
  const summary = summaryText({
    value,
    emptyLabel: emptyLabel ?? translate('select.emptyDefault'),
    nameOf,
    countText: (count) => translate('select.chosenCount', { count }),
  });
  const borderClass = invalid ? 'border-red-500' : 'border-gray-300';

  return (
    <div className="relative" data-testid={id}>
      <button
        id={id}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((open) => !open)}
        className={`flex w-full items-center justify-between rounded-lg border bg-white px-4 py-2 text-start focus:ring-2 focus:ring-yellow-400 focus:outline-none ${borderClass}`}
      >
        <bdi className="truncate text-gray-700">{summary}</bdi>
        <ChevronDown
          className={`ms-2 h-4 w-4 shrink-0 text-gray-500 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {main && (
        <p className="mt-1 text-sm text-gray-600" data-testid={`${id}-main`}>
          {translate('select.main')}: <bdi>{main}</bdi>
        </p>
      )}
      {isOpen && <OptionsPanel id={panelId} options={options} value={value} onChange={onChange} />}
    </div>
  );
}
