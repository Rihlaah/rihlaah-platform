'use client';

import { type ReactNode, useEffect, useRef } from 'react';

import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_SECTION } from '@/lib/utils/hajj-landing-styles';

interface FocusedCardProps {
  id: string;
  title: string;
  /** Takes the focus when it comes in place of what the visitor was filling in. */
  isNew: boolean;
  children: ReactNode;
}

/** A card with its own title. Taking the focus also scrolls it into view. */
export default function FocusedCard({ id, title, isNew, children }: FocusedCardProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (isNew) {
      heading.current?.focus();
    }
  }, [isNew]);
  return (
    <section className={`${PANEL_CARD} flex flex-col gap-3`} aria-labelledby={id}>
      <h2 id={id} ref={heading} tabIndex={-1} className={CARD_TITLE_SECTION}>
        {title}
      </h2>
      {children}
    </section>
  );
}
