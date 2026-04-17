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

  // Get selected values as array
  const selectedValues = isMulti ? (Array.isArray(value) ? value : []) : [];
  const singleValue = !isMulti ? (typeof value === 'string' ? value : '') : '';

  // Filter options based on query and exclude already selected items (for multi-select)
  const filteredOptions = options.filter((option) => {
    const matchesQuery = option.toLowerCase().includes(query.toLowerCase());
    if (isMulti) {
      return matchesQuery && !selectedValues.includes(option);
    }
    return matchesQuery;
  });

  // Handle click outside to close dropdown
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

  // Handle option selection
  const handleSelect = (option: string) => {
    if (isMulti) {
      // Add to array if not already selected
      if (!selectedValues.includes(option)) {
        onChange([...selectedValues, option]);
      }
      // Reset query but keep dropdown open
      setQuery('');
    } else {
      // Single select: replace value and close
      onChange(option);
      setIsOpen(false);
      setQuery('');
    }
  };

  // Handle tag removal (multi-select only)
  const handleRemoveTag = (tagToRemove: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isMulti) {
      const newValues = selectedValues.filter((val) => val !== tagToRemove);
      onChange(newValues);
    }
  };

  // Handle input focus
  const handleFocus = () => {
    setIsOpen(true);
    setQuery('');
  };

  // Handle input change
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
    setIsOpen(true);
  };

  // Display value or query (for single select)
  const displayValue = isMulti ? query : isOpen && query ? query : singleValue;

  // Placeholder text (shorter when tags are present in multi-select)
  const displayPlaceholder =
    isMulti && selectedValues.length > 0 ? 'Typ om te zoeken...' : placeholder;

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Input container with tags (multi-select) or regular input (single-select) */}
      {isMulti ? (
        <div
          className={`${className} flex min-h-[42px] flex-wrap items-center gap-1`}
          style={style}
        >
          {isMulti && selectedValues.length > 0 && (
            <>
              {selectedValues.map((tag, index) => (
                <span
                  key={index}
                  className="mr-1 flex items-center gap-1 rounded bg-gray-100 px-2 py-0.5 text-base text-gray-800"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={(e) => handleRemoveTag(tag, e)}
                    className="transition-colors hover:text-red-600"
                    aria-label={`Verwijder ${tag}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </>
          )}
          <input
            ref={inputRef}
            type="text"
            value={displayValue}
            onChange={handleInputChange}
            onFocus={handleFocus}
            placeholder={displayPlaceholder}
            className={`${selectedValues.length > 0 ? 'min-w-[120px] flex-1' : 'w-full'} border-0 bg-transparent text-base outline-none`}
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

      {/* Dropdown */}
      {isOpen && (
        <div
          className={`absolute z-50 max-h-60 w-full overflow-y-auto rounded-lg border border-gray-300 bg-white shadow-lg ${
            openUpwards ? 'bottom-full mb-1' : 'top-full mt-1'
          }`}
        >
          {filteredOptions.length > 0 ? (
            <ul className="py-1">
              {filteredOptions.map((option, index) => (
                <li
                  key={index}
                  onClick={() => handleSelect(option)}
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
      )}
    </div>
  );
}
