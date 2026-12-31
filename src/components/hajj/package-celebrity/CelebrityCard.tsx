'use client';

import { type ReactNode, useEffect, useId, useRef } from 'react';

import { CH_HEADING, CH_NARROW } from '@/lib/utils/celebrity-package-styles';
import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';

interface CelebrityCardProps {
  title: string;
  level?: 'h1' | 'h2';
  /** A check mark before the title: something was received. */
  isDone?: boolean;
  /** Takes the focus when it comes in place of what the visitor was doing. */
  isNew?: boolean;
  children?: ReactNode;
}

/** A white message or question card with its own title. */
export default function CelebrityCard(props: CelebrityCardProps) {
  const { level: Heading = 'h2', isNew = false } = props;
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => {
    if (isNew) {
      heading.current?.focus();
    }
  }, [isNew]);
  return (
    <section className={`${PANEL_CARD} flex flex-col gap-3`} aria-labelledby={id}>
      <Heading id={id} ref={heading} tabIndex={-1} className={CH_HEADING}>
        {props.isDone && <span aria-hidden="true">✓ </span>}
        {props.title}
      </Heading>
      {props.children}
    </section>
  );
}

/** The width of a card that stands on its own. */
export function CelebrityColumn({ children }: { children: ReactNode }) {
  return <div className={CH_NARROW}>{children}</div>;
}
