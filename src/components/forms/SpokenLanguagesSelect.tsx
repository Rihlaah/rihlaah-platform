'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';

import { Check, ChevronDown } from 'lucide-react';

import {
  mainSpokenLanguageName,
  spokenLanguageLabel,
  type SpokenLanguageNameOf,
} from '@/lib/spoken-languages';
import {
  type FloatingPanelPlacement,
  useFloatingPanelPlacement,
} from '@/hooks/useFloatingPanelPlacement';
import { useSpokenLanguageNames } from '@/hooks/useSpokenLanguageNames';

/** A search field is shown above the options once the list is longer than this. */
const SEARCH_THRESHOLD = 8;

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
  /** Border colour of the organisation's branding, as the other complete-profile selects use. */
  borderColor?: string;
  /** Help text under the field, for example that the first choice is the main language. */
  hint?: string;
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

function matchingOptions(
  options: readonly string[],
  query: string,
  nameOf: SpokenLanguageNameOf,
): readonly string[] {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) {
    return options;
  }
  return options.filter(
    (code) =>
      code === needle || spokenLanguageLabel(code, nameOf).toLocaleLowerCase().includes(needle),
  );
}

type ElementRef = React.RefObject<HTMLElement | null>;

function isInside(insideRefs: ElementRef[], target: EventTarget | null): boolean {
  return insideRefs.some((ref) => ref.current?.contains(target as Node));
}

/**
 * Closes the panel on a click outside [insideRefs] (the field and the panel, which lives in a
 * portal) or on Escape, like a native select.
 */
function useCloseOnOutsideClick(insideRefs: ElementRef[], isOpen: boolean, close: () => void) {
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (!isInside(insideRefs, event.target)) {
        close();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [insideRefs, isOpen, close]);
}

interface SearchFieldProps {
  id: string;
  query: string;
  onQuery: (query: string) => void;
}

function SearchField({ id, query, onQuery }: SearchFieldProps) {
  const translate = useTranslations('pilgrims.spokenLanguages');
  return (
    <div className="border-b border-gray-200 p-2">
      <input
        id={`${id}-search`}
        type="search"
        autoFocus
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        placeholder={translate('select.searchPlaceholder')}
        aria-label={translate('select.searchPlaceholder')}
        className="w-full rounded-md border border-gray-300 px-3 py-1.5 focus:border-transparent focus:ring-2 focus:ring-amber-500 focus:outline-none"
      />
    </div>
  );
}

interface OptionRowProps {
  code: string;
  checked: boolean;
  label: string;
  onToggle: () => void;
}

function OptionRow({ code, checked, label, onToggle }: OptionRowProps) {
  return (
    <label className="flex cursor-pointer items-center gap-2 px-4 py-2 hover:bg-gray-50">
      <input
        type="checkbox"
        value={code}
        checked={checked}
        onChange={onToggle}
        className="h-4 w-4 accent-amber-600"
      />
      <bdi>{label}</bdi>
      {checked && <Check className="ms-auto h-4 w-4 text-amber-600" />}
    </label>
  );
}

interface OptionsPanelProps {
  id: string;
  options: readonly string[];
  value: string[];
  onChange: (value: string[]) => void;
  placement: FloatingPanelPlacement;
  panelRef: React.RefObject<HTMLDivElement | null>;
}

function panelStyle(placement: FloatingPanelPlacement): React.CSSProperties {
  const { top, bottom, left, width, maxHeight } = placement;
  return { top, bottom, left, width, maxHeight };
}

function OptionsPanel({ id, options, value, onChange, placement, panelRef }: OptionsPanelProps) {
  const translate = useTranslations('pilgrims.spokenLanguages');
  const nameOf = useSpokenLanguageNames();
  const [query, setQuery] = useState('');
  const shown = matchingOptions(options, query, nameOf);
  return (
    <div
      ref={panelRef}
      data-testid={`${id}-floating`}
      data-opens-upwards={placement.opensUpwards}
      style={panelStyle(placement)}
      className="fixed z-50 flex flex-col overflow-hidden rounded-lg border border-gray-300 bg-white shadow-lg"
    >
      {options.length > SEARCH_THRESHOLD && (
        <SearchField id={id} query={query} onQuery={setQuery} />
      )}
      <div
        id={id}
        role="group"
        aria-label={translate('select.groupLabel')}
        className="max-h-60 min-h-0 overflow-auto py-1"
      >
        {shown.map((code) => (
          <OptionRow
            key={code}
            code={code}
            checked={value.includes(code)}
            label={spokenLanguageLabel(code, nameOf)}
            onToggle={() => onChange(toggleCode(value, code))}
          />
        ))}
        {shown.length === 0 && (
          <p className="px-4 py-2 text-gray-500">{translate('select.noResults')}</p>
        )}
      </div>
    </div>
  );
}

function triggerClasses(invalid: boolean, borderColor: string | undefined): string {
  const base =
    'flex w-full items-center justify-between rounded-lg border bg-white px-4 py-2 text-start focus:border-transparent focus:ring-2 focus:outline-none';
  if (invalid) {
    return `${base} border-red-500 focus:ring-red-400`;
  }
  return borderColor
    ? `${base} focus:ring-amber-500`
    : `${base} border-gray-300 focus:ring-yellow-400`;
}

interface TriggerProps {
  id: string;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  isOpen: boolean;
  summary: string;
  invalid: boolean;
  borderColor: string | undefined;
  onToggle: () => void;
}

function Trigger({
  id,
  triggerRef,
  isOpen,
  summary,
  invalid,
  borderColor,
  onToggle,
}: TriggerProps) {
  return (
    <button
      ref={triggerRef}
      id={id}
      type="button"
      aria-expanded={isOpen}
      aria-controls={`${id}-panel`}
      onClick={onToggle}
      className={triggerClasses(invalid, borderColor)}
      style={!invalid && borderColor ? { borderColor } : undefined}
    >
      <bdi className="truncate">{summary}</bdi>
      <ChevronDown
        className={`ms-2 h-4 w-4 shrink-0 text-gray-900 ${isOpen ? 'rotate-180' : ''}`}
      />
    </button>
  );
}

function FieldNotes({ id, hint, main }: { id: string; hint?: string; main: string | null }) {
  const translate = useTranslations('pilgrims.spokenLanguages');
  return (
    <>
      {hint && (
        <p className="mt-1 text-sm text-gray-600" data-testid={`${id}-hint`}>
          {hint}
        </p>
      )}
      {main && (
        <p className="mt-1 text-sm text-gray-600" data-testid={`${id}-main`}>
          {translate('select.main')}: <bdi>{main}</bdi>
        </p>
      )}
    </>
  );
}

function useSummary(value: string[], emptyLabel: string | undefined): string {
  const translate = useTranslations('pilgrims.spokenLanguages');
  const nameOf = useSpokenLanguageNames();
  return summaryText({
    value,
    emptyLabel: emptyLabel ?? translate('select.emptyDefault'),
    nameOf,
    countText: (count) => translate('select.chosenCount', { count }),
  });
}

export default function SpokenLanguagesSelect({
  id,
  options,
  value,
  onChange,
  emptyLabel,
  invalid = false,
  hideMain = false,
  borderColor,
  hint,
}: SpokenLanguagesSelectProps) {
  const nameOf = useSpokenLanguageNames();
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [insideRefs] = useState<ElementRef[]>(() => [triggerRef, panelRef]);
  useCloseOnOutsideClick(insideRefs, isOpen, () => setIsOpen(false));
  const placement = useFloatingPanelPlacement(triggerRef, isOpen);
  const summary = useSummary(value, emptyLabel);
  const main = hideMain ? null : mainSpokenLanguageName(value, nameOf);

  return (
    <div data-testid={id}>
      <div className="relative">
        <Trigger
          id={id}
          triggerRef={triggerRef}
          isOpen={isOpen}
          summary={summary}
          invalid={invalid}
          borderColor={borderColor}
          onToggle={() => setIsOpen((open) => !open)}
        />
        {isOpen &&
          placement &&
          createPortal(
            <OptionsPanel
              id={`${id}-panel`}
              options={options}
              value={value}
              onChange={onChange}
              placement={placement}
              panelRef={panelRef}
            />,
            document.body,
          )}
      </div>
      <FieldNotes id={id} hint={hint} main={main} />
    </div>
  );
}
