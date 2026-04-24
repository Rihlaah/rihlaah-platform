'use client';

import { useEffect, useRef, useState } from 'react';

import { X } from 'lucide-react';

interface SearchableSelectProps {
  value: string | string[];
  onChange: (value: string | string[]) => void;
  options: string[];
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  required?: boolean;
  openUpwards?: boolean;
  isMulti?: boolean;
}

function SelectedTags({
  tags,
  onRemove,
}: {
  tags: string[];
  onRemove: (tag: string, e: React.MouseEvent) => void;
}) {
  if (tags.length === 0) {
    return null;
  }

  return (
    <>
      {tags.map((tag, index) => (
        <span
          key={index}
          className="mr-1 flex items-center gap-1 rounded bg-gray-100 px-2 py-0.5 text-base text-gray-800"
        >
          {tag}
          <button
            type="button"
            onClick={(e) => onRemove(tag, e)}
            className="transition-colors hover:text-red-600"
            aria-label={`Verwijder ${tag}`}
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
    </>
  );
}

function SearchableDropdownList({
  options,
  onSelect,
  openUpwards,
}: {
  options: string[];
  onSelect: (option: string) => void;
  openUpwards: boolean;
}) {
  const positionClass = openUpwards ? 'bottom-full mb-1' : 'top-full mt-1';

  return (
    <div
      className={`absolute z-50 max-h-60 w-full overflow-y-auto rounded-lg border border-gray-300 bg-white shadow-lg ${positionClass}`}
    >
      {options.length > 0 ? (
        <ul className="py-1">
          {options.map((option, index) => (
            <li
              key={index}
              onClick={() => onSelect(option)}
              className="cursor-pointer px-4 py-2 transition-colors hover:bg-gray-100"
            >
              {option}
            </li>
          ))}
        </ul>
      ) : (
        <div className="px-4 py-2 text-sm text-gray-500">Geen resultaten gevonden</div>
      )}
    </div>
  );
}

function MultiSelectInput({
  className,
  style,
  selectedValues,
  displayValue,
  displayPlaceholder,
  inputRef,
  required,
  onRemoveTag,
  onInputChange,
  onFocus,
}: {
  className: string;
  style?: React.CSSProperties;
  selectedValues: string[];
  displayValue: string;
  displayPlaceholder: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  required: boolean;
  onRemoveTag: (tag: string, e: React.MouseEvent) => void;
  onInputChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onFocus: () => void;
}) {
  const inputWidthClass = selectedValues.length > 0 ? 'min-w-[120px] flex-1' : 'w-full';

  return (
    <div className={`${className} flex min-h-[42px] flex-wrap items-center gap-1`} style={style}>
      <SelectedTags tags={selectedValues} onRemove={onRemoveTag} />
      <input
        ref={inputRef}
        type="text"
        value={displayValue}
        onChange={onInputChange}
        onFocus={onFocus}
        placeholder={displayPlaceholder}
        className={`${inputWidthClass} border-0 bg-transparent text-base outline-none`}
        required={required}
        autoComplete="off"
      />
    </div>
  );
}

function getDisplayValue(params: {
  isMulti: boolean;
  isOpen: boolean;
  query: string;
  singleValue: string;
}) {
  const { isMulti, isOpen, query, singleValue } = params;
  if (isMulti) {
    return query;
  }
  if (isOpen && query) {
    return query;
  }
  return singleValue;
}

function filterOptions(params: {
  options: string[];
  query: string;
  isMulti: boolean;
  selectedValues: string[];
}) {
  const { options, query, isMulti, selectedValues } = params;
  return options.filter((option) => {
    const matchesQuery = option.toLowerCase().includes(query.toLowerCase());
    return isMulti ? matchesQuery && !selectedValues.includes(option) : matchesQuery;
  });
}

function useSelectHandlers(params: {
  isMulti: boolean;
  selectedValues: string[];
  onChange: (value: string | string[]) => void;
  setQuery: (query: string) => void;
  setIsOpen: (open: boolean) => void;
}) {
  const { isMulti, selectedValues, onChange, setQuery, setIsOpen } = params;

  const handleSelect = (option: string) => {
    if (isMulti) {
      if (!selectedValues.includes(option)) {
        onChange([...selectedValues, option]);
      }
      setQuery('');
    } else {
      onChange(option);
      setIsOpen(false);
      setQuery('');
    }
  };

  const handleRemoveTag = (tagToRemove: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(selectedValues.filter((val) => val !== tagToRemove));
  };

  const handleFocus = () => {
    setIsOpen(true);
    setQuery('');
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
    setIsOpen(true);
  };

  return { handleSelect, handleRemoveTag, handleFocus, handleInputChange };
}

function useClickOutsideClose(
  isOpen: boolean,
  containerRef: React.RefObject<HTMLDivElement | null>,
  onClose: () => void,
) {
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, containerRef, onClose]);
}

interface SelectInputRendererProps {
  isMulti: boolean;
  className: string;
  style?: React.CSSProperties;
  selectedValues: string[];
  displayValue: string;
  displayPlaceholder: string;
  inputRef: React.RefObject<HTMLInputElement | null>;
  required: boolean;
  handlers: ReturnType<typeof useSelectHandlers>;
}

function SelectInputRenderer({
  isMulti,
  className,
  style,
  selectedValues,
  displayValue,
  displayPlaceholder,
  inputRef,
  required,
  handlers,
}: SelectInputRendererProps) {
  const { handleRemoveTag, handleInputChange, handleFocus } = handlers;

  if (isMulti) {
    return (
      <MultiSelectInput
        className={className}
        style={style}
        selectedValues={selectedValues}
        displayValue={displayValue}
        displayPlaceholder={displayPlaceholder}
        inputRef={inputRef}
        required={required}
        onRemoveTag={handleRemoveTag}
        onInputChange={handleInputChange}
        onFocus={handleFocus}
      />
    );
  }

  return (
    <input
      ref={inputRef}
      type="text"
      value={displayValue}
      onChange={handleInputChange}
      onFocus={handleFocus}
      placeholder={displayPlaceholder}
      className={className}
      style={style}
      required={required}
      autoComplete="off"
    />
  );
}

function deriveSelectValues(params: {
  value: string | string[];
  isMulti: boolean;
  placeholder: string;
  selectedValues: string[];
}) {
  const { value, isMulti, placeholder, selectedValues } = params;
  const singleValue = !isMulti && typeof value === 'string' ? value : '';
  const hasSelections = isMulti && selectedValues.length > 0;
  const displayPlaceholder = hasSelections ? 'Typ om te zoeken...' : placeholder;
  return { singleValue, displayPlaceholder };
}

type SelectStateResult = {
  isOpen: boolean;
  setIsOpen: (v: boolean) => void;
  query: string;
  setQuery: (v: string) => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
  inputRef: React.RefObject<HTMLInputElement | null>;
};

function useSelectState(): SelectStateResult {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  return { isOpen, setIsOpen, query, setQuery, containerRef, inputRef };
}

export default function SearchableSelect(props: SearchableSelectProps) {
  const {
    value,
    onChange,
    options,
    placeholder = 'Zoek en selecteer...',
    className = '',
    style,
    required = false,
    openUpwards = false,
    isMulti = false,
  } = props;
  const { isOpen, setIsOpen, query, setQuery, containerRef, inputRef } = useSelectState();

  const selectedValues = isMulti && Array.isArray(value) ? value : [];
  const { singleValue, displayPlaceholder } = deriveSelectValues({
    value,
    isMulti,
    placeholder,
    selectedValues,
  });
  const filteredOptions = filterOptions({ options, query, isMulti, selectedValues });
  const displayValue = getDisplayValue({ isMulti, isOpen, query, singleValue });
  const handlers = useSelectHandlers({ isMulti, selectedValues, onChange, setQuery, setIsOpen });

  useClickOutsideClose(isOpen, containerRef, () => {
    setIsOpen(false);
    setQuery('');
  });

  return (
    <div ref={containerRef} className="relative w-full">
      <SelectInputRenderer
        isMulti={isMulti}
        className={className}
        style={style}
        selectedValues={selectedValues}
        displayValue={displayValue}
        displayPlaceholder={displayPlaceholder}
        inputRef={inputRef}
        required={required}
        handlers={handlers}
      />
      {isOpen && (
        <SearchableDropdownList
          options={filteredOptions}
          onSelect={handlers.handleSelect}
          openUpwards={openUpwards}
        />
      )}
    </div>
  );
}
