'use client';

import { Camera, ChevronDown } from 'lucide-react';

import { FOCUS_RING, PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_PERSON } from '@/lib/utils/hajj-landing-styles';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

import type { ReactNode } from 'react';

const CONTENT_ID = 'hajj-documents-content';
const TOGGLE = `${FOCUS_RING} mt-2 min-h-11 text-base font-bold text-[var(--hajj-ink)] underline underline-offset-4 [[data-hajj-skin=celebrity]_&]:font-medium`;

interface PhotoBlockProps {
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function Title() {
  const copy = useHajjCopy();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pe-9">
      <h5 id="hajj-documents-title" className={CARD_TITLE_PERSON}>
        {copy('registration.documents.title')}
      </h5>
      <span className="rounded-full bg-[var(--hajj-surface-deep)] px-3 py-0.5 text-sm font-medium text-[var(--hajj-ink)]">
        {copy('registration.documents.badge')}
      </span>
    </div>
  );
}

/**
 * Card #861: the optional photos in one card, closed by default. The content stays mounted while it
 * is closed, so an open crop screen survives.
 */
export default function PhotoBlock({ isOpen, onToggle, children }: PhotoBlockProps) {
  const copy = useHajjCopy();
  return (
    <section className={PANEL_CARD} aria-labelledby="hajj-documents-title">
      <div className="relative flex items-start gap-3 sm:gap-4">
        <Camera aria-hidden="true" className="h-6 w-6 shrink-0 text-[var(--hajj-accent-dark)]" />
        <div className="min-w-0 flex-1">
          <Title />
          <p className="mt-2 text-[15px] text-[var(--hajj-muted)]">
            {copy('registration.documents.intro')}
          </p>
          <button
            type="button"
            className={TOGGLE}
            aria-expanded={isOpen}
            aria-controls={CONTENT_ID}
            onClick={onToggle}
          >
            {copy(`registration.documents.${isOpen ? 'collapse' : 'expand'}`)}
            {/* Part of the button: one tab stop, and a tap on the arrow works too. */}
            <ChevronDown
              aria-hidden="true"
              className={`absolute end-0 top-0 h-6 w-6 ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>
      <div id={CONTENT_ID} hidden={!isOpen}>
        <div className="mt-5 flex flex-col gap-4">{children}</div>
      </div>
    </section>
  );
}
