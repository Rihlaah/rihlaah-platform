'use client';

import { useRef } from 'react';

import { FOCUS_RING } from '@/lib/utils/hajj-guide-styles';

import type { HajjStep } from '@/lib/types/hajj';
import type { KeyboardEvent } from 'react';

interface GuideStepListProps {
  steps: HajjStep[];
  phaseLabels: string[];
  currentKey: string;
  done: Record<string, boolean>;
  onSelect: (stepKey: string) => void;
}

// Steps grouped by phase: a numbered circle, a green check when done, a dark
// pill for the open step. Every item is a button; arrow keys move between them.
export default function GuideStepList({
  steps,
  phaseLabels,
  currentKey,
  done,
  onSelect,
}: GuideStepListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const phases = [...new Set(steps.map((step) => step.phase))];

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return;
    }
    const buttons = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    const index = buttons.findIndex((button) => button === document.activeElement);
    const next = buttons[index + (event.key === 'ArrowDown' ? 1 : -1)];
    if (next) {
      event.preventDefault();
      next.focus();
    }
  }

  return (
    <nav aria-label="Stappen van de inschrijving">
      <div ref={listRef} onKeyDown={moveFocus} className="flex flex-col gap-5">
        {phases.map((phase, index) => (
          <section key={phase} aria-label={phaseLabels[index]}>
            <h3 className="mb-2 px-1 text-xs font-bold tracking-wide text-[var(--hajj-accent-dark)] uppercase">
              {index + 1}. {phaseLabels[index]}
            </h3>
            <ol className="flex flex-col gap-1">
              {steps
                .filter((step) => step.phase === phase)
                .map((step) => (
                  <StepListItem
                    key={step.key}
                    step={step}
                    isCurrent={step.key === currentKey}
                    isDone={!!done[step.key]}
                    onSelect={onSelect}
                  />
                ))}
            </ol>
          </section>
        ))}
      </div>
    </nav>
  );
}

interface StepListItemProps {
  step: HajjStep;
  isCurrent: boolean;
  isDone: boolean;
  onSelect: (stepKey: string) => void;
}

function StepListItem({ step, isCurrent, isDone, onSelect }: StepListItemProps) {
  const rowClass = isCurrent
    ? 'bg-[var(--hajj-ink)] text-white'
    : 'text-[var(--hajj-ink)] hover:bg-[var(--hajj-surface-deep)]';
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(step.key)}
        aria-current={isCurrent ? 'step' : undefined}
        className={`${FOCUS_RING} flex min-h-11 w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-[15px] leading-snug font-medium ${rowClass}`}
      >
        <StepBadge number={step.number} isDone={isDone} isCurrent={isCurrent} />
        <span>
          {step.title}
          {isDone && <span className="sr-only"> (gelukt)</span>}
        </span>
      </button>
    </li>
  );
}

function StepBadge({
  number,
  isDone,
  isCurrent,
}: {
  number: number;
  isDone: boolean;
  isCurrent: boolean;
}) {
  const color = badgeColor(isDone, isCurrent);
  return (
    <span
      aria-hidden="true"
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${color}`}
    >
      {isDone ? '✓' : number}
    </span>
  );
}

function badgeColor(isDone: boolean, isCurrent: boolean): string {
  if (isDone) {
    return 'bg-emerald-600 text-white';
  }
  return isCurrent
    ? 'bg-white text-[var(--hajj-ink)]'
    : 'bg-[var(--hajj-surface-deep)] text-[var(--hajj-ink)]';
}
