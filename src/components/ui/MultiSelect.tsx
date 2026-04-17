'use client';

import { useEffect, useRef, useState } from 'react';

import { Check, ChevronDown } from 'lucide-react';

interface MultiSelectOption {
  value: string;
  label: string;
}

interface MultiSelectProps {
  options: MultiSelectOption[];
  selectedValues: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  singularLabel?: string; // Bijv. "reis" voor "1 reis geselecteerd"
  pluralLabel?: string; // Bijv. "reizen" voor "2 reizen geselecteerd"
}

export default function MultiSelect({
  options,
  selectedValues,
  onChange,
  placeholder = 'Selecteer opties',
  singularLabel: _singularLabel = 'item',
  pluralLabel = 'items',
}: MultiSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleSelectAll = () => {
    onChange([]);
  };

  const handleToggleOption = (value: string) => {
    if (selectedValues.includes(value)) {
      // Remove from selection
      onChange(selectedValues.filter((selected) => selected !== value));
    } else {
      // Add to selection
      onChange([...selectedValues, value]);
    }
  };

  const getButtonText = () => {
    if (selectedValues.length === 0) {
      return placeholder;
    }

    if (selectedValues.length === 1) {
      const selectedOption = options.find((opt) => opt.value === selectedValues[0]);
      return selectedOption?.label || placeholder;
    }

    return `${selectedValues.length} ${pluralLabel} geselecteerd`;
  };

  const isAllSelected = selectedValues.length === 0;

  return (
    <div ref={containerRef} className="relative">
      {/* Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex w-full items-center justify-between rounded-lg border border-gray-300 bg-white px-4 py-2 text-left transition-colors hover:bg-gray-50 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
      >
        <span className="truncate text-gray-700">{getButtonText()}</span>
        <ChevronDown
          className={`ml-2 h-4 w-4 flex-shrink-0 text-gray-500 transition-transform ${
            isOpen ? 'rotate-180 transform' : ''
          }`}
        />
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute z-50 mt-2 max-h-60 w-full overflow-auto rounded-lg border border-gray-300 bg-white shadow-lg">
          {/* Select All Option */}
          <button
            type="button"
            onClick={handleSelectAll}
            className="flex w-full items-center gap-2 px-4 py-2 text-left transition-colors hover:bg-gray-50"
          >
            <div
              className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border-2 ${
                isAllSelected ? 'border-yellow-500 bg-yellow-500' : 'border-gray-300'
              }`}
            >
              {isAllSelected && <Check className="h-3 w-3 text-white" />}
            </div>
            <span className="font-medium text-gray-700">{placeholder}</span>
          </button>

          {/* Divider */}
          <div className="border-t border-gray-200"></div>

          {/* Options */}
          {options.map((option) => {
            const isSelected = selectedValues.includes(option.value);
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => handleToggleOption(option.value)}
                className="flex w-full items-center gap-2 px-4 py-2 text-left transition-colors hover:bg-gray-50"
              >
                <div
                  className={`flex h-4 w-4 flex-shrink-0 items-center justify-center rounded border-2 ${
                    isSelected ? 'border-yellow-500 bg-yellow-500' : 'border-gray-300'
                  }`}
                >
                  {isSelected && <Check className="h-3 w-3 text-white" />}
                </div>
                <span className="text-gray-700">{option.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
