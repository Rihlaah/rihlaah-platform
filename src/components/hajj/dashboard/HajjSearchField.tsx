'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import { Search } from 'lucide-react';

const DEBOUNCE_MS = 300;

interface HajjSearchFieldProps {
  /** The term as it is in the URL now. */
  value: string;
  onSearch: (term: string) => void;
  /** Another list (card #860) names what it searches; else the registrations. */
  label?: string;
  placeholder?: string;
}

/** One search box; typing is debounced before the term goes to the URL. */
export default function HajjSearchField(props: HajjSearchFieldProps) {
  const { value, onSearch } = props;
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
    <div className="relative">
      <Search
        className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-500"
        aria-hidden="true"
      />
      <input
        type="search"
        aria-label={props.label ?? translate('label')}
        placeholder={props.placeholder ?? translate('placeholder')}
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        className="block w-full rounded-lg border border-gray-300 py-3 ps-12 pe-4 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
      />
    </div>
  );
}
