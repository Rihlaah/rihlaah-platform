'use client';

import { useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

import { countPilgrimExtras, type PilgrimExtra } from '@/lib/booking-extras/trip-extras-list';
import { useCloseOnOutsideClick } from '@/hooks/useCloseOnOutsideClick';

interface PilgrimExtrasCellProps {
  pilgrimName: string;
  extras: PilgrimExtra[] | undefined;
}

/** Small count of a pilgrim's extras; the popover lists full names with quantities. */
export default function PilgrimExtrasCell({ pilgrimName, extras }: PilgrimExtrasCellProps) {
  const translate = useTranslations('pilgrims.extras');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement>(null);
  const popoverId = useId();
  const count = countPilgrimExtras(extras);

  useCloseOnOutsideClick(containerRef, isOpen, () => setIsOpen(false));

  if (count === 0 || !extras) {
    return null;
  }

  return (
    <span
      ref={containerRef}
      className="relative inline-block"
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
      onKeyDown={(event) => event.key === 'Escape' && setIsOpen(false)}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={popoverId}
        aria-label={translate('cellLabel', { name: pilgrimName, count })}
        onClick={(event) => {
          event.stopPropagation();
          setIsOpen(true);
        }}
        className="rounded-full bg-yellow-100 px-3 py-0.5 text-sm font-semibold text-gray-800 hover:bg-yellow-200 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
      >
        {count}
      </button>
      {isOpen && (
        <ul
          id={popoverId}
          data-testid="pilgrim-extras-popover"
          onClick={(event) => event.stopPropagation()}
          className="absolute start-0 top-full z-20 mt-1 w-64 max-w-[80vw] space-y-1 rounded-lg border border-gray-200 bg-white p-3 text-sm text-gray-800 shadow-lg"
        >
          {extras.map((extra) => (
            <li key={extra.extraCode} className="flex justify-between gap-3">
              <span className="min-w-0 break-words">{extra.extraName}</span>
              <span className="shrink-0 font-semibold">×{extra.quantity}</span>
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}
