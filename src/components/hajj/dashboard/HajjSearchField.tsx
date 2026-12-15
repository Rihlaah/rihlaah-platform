'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

const DEBOUNCE_MS = 300;

interface HajjSearchFieldProps {
  /** The term as it is in the URL now. */
  value: string;
  onSearch: (term: string) => void;
}

/** One search box; typing is debounced before the term goes to the URL. */
export default function HajjSearchField({ value, onSearch }: HajjSearchFieldProps) {
  const translate = useTranslations('hajj.dashboard.search');
  const [typed, setTyped] = useState(value);

  useEffect(() => {
    setTyped(value);
  }, [value]);

  useEffect(() => {
    if (typed.trim() === value.trim()) {
      return;
    }
    const timer = setTimeout(() => onSearch(typed.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [typed, value, onSearch]);

  return (
    <input
      type="search"
      aria-label={translate('label')}
      placeholder={translate('placeholder')}
      value={typed}
      onChange={(event) => setTyped(event.target.value)}
      className="block w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 sm:w-[30rem]"
    />
  );
}
