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

export default function SearchableSelect({
  value,
  onChange,
  options,
  placeholder = 'Zoek en selecteer...',
  className = '',
  style,
  required = false,
  openUpwards = false,
  isMulti = false,
}: SearchableSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedValues = isMulti && Array.isArray(value) ? value : [];
  const singleValue = !isMulti && typeof value === 'string' ? value : '';

  const filteredOptions = options.filter((option) => {
    const matchesQuery = option.toLowerCase().includes(query.toLowerCase());
    if (isMulti) {
      return matchesQuery && !selectedValues.includes(option);
    }
    return matchesQuery;
  });

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setQuery('');
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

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

  const getDisplayValue = () => {
    if (isMulti) {
      return query;
    }
    if (isOpen && query) {
      return query;
    }
    return singleValue;
  };
  const displayValue = getDisplayValue();

  const displayPlaceholder =
    isMulti && selectedValues.length > 0 ? 'Typ om te zoeken...' : placeholder;

  const hasSelectedTags = selectedValues.length > 0;
  const inputWidthClass = hasSelectedTags ? 'min-w-[120px] flex-1' : 'w-full';

  return (
    <div ref={containerRef} className="relative w-full">
      {isMulti ? (
        <div
          className={`${className} flex min-h-[42px] flex-wrap items-center gap-1`}
          style={style}
        >
          <SelectedTags tags={selectedValues} onRemove={handleRemoveTag} />
          <input
            ref={inputRef}
            type="text"
            value={displayValue}
            onChange={handleInputChange}
            onFocus={handleFocus}
            placeholder={displayPlaceholder}
            className={`${inputWidthClass} border-0 bg-transparent text-base outline-none`}
            required={required}
            autoComplete="off"
          />
        </div>
      ) : (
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
      )}

      {isOpen && (
        <SearchableDropdownList
          options={filteredOptions}
          onSelect={handleSelect}
          openUpwards={openUpwards}
        />
      )}
    </div>
  );
}
