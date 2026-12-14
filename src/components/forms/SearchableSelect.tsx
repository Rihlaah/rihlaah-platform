'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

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
  /** The label shown for a stored option value (default: the value itself). */
  getOptionLabel?: (option: string) => string;
}

const SAME_LABEL = (option: string) => option;

function SelectedTags({
  tags,
  onRemove,
  getLabel,
}: {
  tags: string[];
  onRemove: (tag: string, e: React.MouseEvent) => void;
  getLabel: (option: string) => string;
}) {
  const translate = useTranslations('common.select');
  if (tags.length === 0) {
    return null;
  }

  return (
    <>
      {tags.map((tag, index) => (
        <span
          key={index}
          className="me-1 flex items-center gap-1 rounded bg-gray-100 px-2 py-0.5 text-base text-gray-800"
        >
          {getLabel(tag)}
          <button
            type="button"
            onClick={(e) => onRemove(tag, e)}
            className="transition-colors hover:text-red-600"
            aria-label={translate('remove', { name: getLabel(tag) })}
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
  getLabel,
}: {
  options: string[];
  onSelect: (option: string) => void;
  openUpwards: boolean;
  getLabel: (option: string) => string;
}) {
  const translate = useTranslations('common.select');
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
              {getLabel(option)}
            </li>
          ))}
        </ul>
      ) : (
        <div className="px-4 py-2 text-sm text-gray-500">{translate('noResults')}</div>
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
  getLabel,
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
  getLabel: (option: string) => string;
}) {
  const inputWidthClass = selectedValues.length > 0 ? 'min-w-[120px] flex-1' : 'w-full';

  return (
    <div className={`${className} flex min-h-[42px] flex-wrap items-center gap-1`} style={style}>
      <SelectedTags tags={selectedValues} onRemove={onRemoveTag} getLabel={getLabel} />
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
  getLabel: (option: string) => string;
}) {
  const { options, query, isMulti, selectedValues, getLabel } = params;
  return options.filter((option) => {
    const matchesQuery = getLabel(option).toLowerCase().includes(query.toLowerCase());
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
  getLabel: (option: string) => string;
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
  getLabel,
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
        getLabel={getLabel}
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
  typeToSearch: string;
  selectedValues: string[];
  getLabel: (option: string) => string;
}) {
  const { value, isMulti, placeholder, typeToSearch, selectedValues, getLabel } = params;
  const singleValue = !isMulti && typeof value === 'string' ? getLabel(value) : '';
  const hasSelections = isMulti && selectedValues.length > 0;
  const displayPlaceholder = hasSelections ? typeToSearch : placeholder;
  return { singleValue, displayPlaceholder };
}

interface SelectViewParams {
  value: string | string[];
  options: string[];
  query: string;
  isOpen: boolean;
  isMulti: boolean;
  placeholder: string;
  typeToSearch: string;
  selectedValues: string[];
  getLabel: (option: string) => string;
}

function deriveSelectView(params: SelectViewParams) {
  const { options, query, isOpen, isMulti, selectedValues, getLabel } = params;
  const { singleValue, displayPlaceholder } = deriveSelectValues(params);
  return {
    displayPlaceholder,
    displayValue: getDisplayValue({ isMulti, isOpen, query, singleValue }),
    filteredOptions: filterOptions({ options, query, isMulti, selectedValues, getLabel }),
  };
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

function useSelectTexts(placeholder: string | undefined) {
  const translate = useTranslations('common.select');
  return {
    placeholder: placeholder ?? translate('placeholder'),
    typeToSearch: translate('typeToSearch'),
  };
}

export default function SearchableSelect(props: SearchableSelectProps) {
  const {
    value,
    onChange,
    options,
    placeholder: placeholderProp,
    getOptionLabel = SAME_LABEL,
    className = '',
    style,
    required = false,
    openUpwards = false,
    isMulti = false,
  } = props;
  const texts = useSelectTexts(placeholderProp);
  const { isOpen, setIsOpen, query, setQuery, containerRef, inputRef } = useSelectState();
  const selectedValues = isMulti && Array.isArray(value) ? value : [];
  const { displayValue, displayPlaceholder, filteredOptions } = deriveSelectView({
    ...texts,
    ...{ value, options, query, isOpen, isMulti, selectedValues, getLabel: getOptionLabel },
  });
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
        getLabel={getOptionLabel}
      />
      {isOpen && (
        <SearchableDropdownList
          options={filteredOptions}
          onSelect={handlers.handleSelect}
          openUpwards={openUpwards}
          getLabel={getOptionLabel}
        />
      )}
    </div>
  );
}
