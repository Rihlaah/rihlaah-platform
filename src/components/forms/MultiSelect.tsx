'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { Check, ChevronDown } from 'lucide-react';

import type { Translate } from '@/lib/i18n/translate';

interface MultiSelectOption {
  value: string;
  label: string;
}

interface MultiSelectProps {
  options: MultiSelectOption[];
  selectedValues: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  singularLabel?: string;
  pluralLabel?: string;
}

function MultiSelectCheckbox({ isChecked }: { isChecked: boolean }) {
  const checkedClass = isChecked ? 'border-yellow-500 bg-yellow-500' : 'border-gray-300';

  return (
    <div
      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border-2 ${checkedClass}`}
    >
      {isChecked && <Check className="h-3 w-3 text-white" />}
    </div>
  );
}

interface MultiSelectDropdownProps {
  options: MultiSelectOption[];
  selectedValues: string[];
  isAllSelected: boolean;
  placeholder: string;
  onSelectAll: () => void;
  onToggle: (value: string) => void;
}

function MultiSelectDropdown({
  options,
  selectedValues,
  isAllSelected,
  placeholder,
  onSelectAll,
  onToggle,
}: MultiSelectDropdownProps) {
  return (
    <div className="absolute z-50 mt-2 max-h-60 w-full overflow-auto rounded-lg border border-gray-300 bg-white shadow-lg">
      <button
        type="button"
        onClick={onSelectAll}
        className="flex w-full items-center gap-2 px-4 py-2 text-start transition-colors hover:bg-gray-50"
      >
        <MultiSelectCheckbox isChecked={isAllSelected} />
        <span className="font-medium text-gray-700">{placeholder}</span>
      </button>
      <div className="border-t border-gray-200"></div>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onToggle(option.value)}
          className="flex w-full items-center gap-2 px-4 py-2 text-start transition-colors hover:bg-gray-50"
        >
          <MultiSelectCheckbox isChecked={selectedValues.includes(option.value)} />
          <span className="text-gray-700">{option.label}</span>
        </button>
      ))}
    </div>
  );
}

function getButtonText(params: {
  selectedValues: string[];
  options: MultiSelectOption[];
  placeholder: string;
  pluralLabel: string;
  translate: Translate;
}) {
  const { selectedValues, options, placeholder, pluralLabel, translate } = params;
  if (selectedValues.length === 0) {
    return placeholder;
  }
  if (selectedValues.length === 1) {
    const selectedOption = options.find((opt) => opt.value === selectedValues[0]);
    return selectedOption?.label || placeholder;
  }
  return translate('selectedCount', { count: selectedValues.length, label: pluralLabel });
}

interface MultiSelectTriggerProps {
  buttonText: string;
  isOpen: boolean;
  onToggle: () => void;
}

function MultiSelectTrigger({ buttonText, isOpen, onToggle }: MultiSelectTriggerProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full items-center justify-between rounded-lg border border-gray-300 bg-white px-4 py-2 text-start transition-colors hover:bg-gray-50 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
    >
      <span className="truncate text-gray-700">{buttonText}</span>
      <ChevronDown
        className={`ms-2 h-4 w-4 shrink-0 text-gray-500 transition-transform ${
          isOpen ? 'rotate-180 transform' : ''
        }`}
      />
    </button>
  );
}

function makeClickOutsideHandler(ref: React.RefObject<HTMLDivElement | null>, onClose: () => void) {
  return (event: MouseEvent) => {
    if (ref.current && !ref.current.contains(event.target as Node)) {
      onClose();
    }
  };
}

function useMultiSelectOpenState() {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = makeClickOutsideHandler(containerRef, () => setIsOpen(false));
    if (isOpen) {
      document.addEventListener('mousedown', handler);
    }
    return () => {
      document.removeEventListener('mousedown', handler);
    };
  }, [isOpen]);

  return { isOpen, setIsOpen, containerRef };
}

export default function MultiSelect({
  options,
  selectedValues,
  onChange,
  placeholder: placeholderProp,
  singularLabel: _singularLabel,
  pluralLabel: pluralLabelProp,
}: MultiSelectProps) {
  const translate = useTranslations('common.select');
  const placeholder = placeholderProp ?? translate('multiPlaceholder');
  const pluralLabel = pluralLabelProp ?? translate('defaultPlural');
  const { isOpen, setIsOpen, containerRef } = useMultiSelectOpenState();

  const handleToggleOption = (value: string) => {
    if (selectedValues.includes(value)) {
      onChange(selectedValues.filter((selected) => selected !== value));
    } else {
      onChange([...selectedValues, value]);
    }
  };

  const buttonText = getButtonText({
    selectedValues,
    options,
    placeholder,
    pluralLabel,
    translate,
  });
  const isAllSelected = selectedValues.length === 0;

  return (
    <div ref={containerRef} className="relative">
      <MultiSelectTrigger
        buttonText={buttonText}
        isOpen={isOpen}
        onToggle={() => setIsOpen(!isOpen)}
      />
      {isOpen && (
        <MultiSelectDropdown
          options={options}
          selectedValues={selectedValues}
          isAllSelected={isAllSelected}
          placeholder={placeholder}
          onSelectAll={() => onChange([])}
          onToggle={handleToggleOption}
        />
      )}
    </div>
  );
}
