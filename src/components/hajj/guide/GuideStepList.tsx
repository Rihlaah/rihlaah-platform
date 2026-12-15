'use client';

import { useRef } from 'react';

import { FOCUS_RING } from '@/lib/utils/hajj-guide-styles';
import { PANEL_TITLE } from '@/lib/utils/hajj-landing-styles';
import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

import type { HajjStep } from '@/lib/types/hajj';
import type { KeyboardEvent } from 'react';

interface GuideStepListProps {
  steps: HajjStep[];
  phaseLabels: string[];
  currentKey: string;
  done: Record<string, boolean>;
  onSelect: (stepKey: string) => void;
  // The side panel on a wide screen shows "Stap n van N" as its title, like "Uw selectie".
  hasPanelTitle?: boolean;
}

// Steps grouped by phase as a vertical timeline: numbered circles joined by a thin line (accent
// when done or open, pale when later), the open step in a white card with an accent border. Every item is a button; arrow keys move between them.
export default function GuideStepList({
  steps,
  phaseLabels,
  currentKey,
  done,
  onSelect,
  hasPanelTitle = false,
}: GuideStepListProps) {
  const copy = useHajjCopy();
  const { listRef, moveFocus } = useArrowKeyFocus();
  const phases = [...new Set(steps.map((step) => step.phase))];

  return (
    <nav aria-label={copy('guide.list.label')}>
      {hasPanelTitle && <PanelTitle steps={steps} currentKey={currentKey} />}
      <div ref={listRef} onKeyDown={moveFocus} className="flex flex-col gap-4">
        {phases.map((phase, index) => (
          <section key={phase} aria-label={phaseLabels[index]}>
            <h3
              dir="auto"
              className="mb-2 px-2 text-[18px] font-bold text-[var(--hajj-ink)] [[data-hajj-skin=celebrity]_&]:text-[15px] [[data-hajj-skin=celebrity]_&]:font-medium [[data-hajj-skin=celebrity]_&]:text-[var(--hajj-accent-dark)]"
            >
              {phaseLabels[index]}
            </h3>
            <ol className="relative flex flex-col gap-1 before:absolute before:start-[23px] before:top-5 before:bottom-5 before:w-px before:bg-[var(--hajj-surface-deep)]">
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

function useArrowKeyFocus() {
  const listRef = useRef<HTMLDivElement>(null);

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

  return { listRef, moveFocus };
}

interface StepListItemProps {
  step: HajjStep;
  isCurrent: boolean;
  isDone: boolean;
  onSelect: (stepKey: string) => void;
}

function StepListItem({ step, isCurrent, isDone, onSelect }: StepListItemProps) {
  const copy = useHajjCopy();
  const rowClass = isCurrent
    ? 'border-[var(--hajj-accent)] bg-white ring-1 ring-[var(--hajj-accent)] [[data-hajj-skin=celebrity]_&]:ring-0 [[data-hajj-skin=celebrity]_&]:shadow-[4px_4px_60px_4px_rgba(0,0,0,0.08)]'
    : 'border-transparent hover:bg-[var(--hajj-surface)]';
  return (
    <li className="relative">
      <button
        type="button"
        onClick={() => onSelect(step.key)}
        aria-current={isCurrent ? 'step' : undefined}
        className={`${FOCUS_RING} flex min-h-11 w-full items-center gap-3 rounded-xl border px-2 py-2 text-start text-base leading-snug text-[var(--hajj-ink)] [[data-hajj-skin=celebrity]_&]:rounded-[10px] [[data-hajj-skin=celebrity]_&]:border-0 [[data-hajj-skin=celebrity]_&]:border-r-[8px] [[data-hajj-skin=celebrity]_&]:text-[15px] ${rowClass}`}
      >
        <StepBadge number={step.number} isDone={isDone} isCurrent={isCurrent} />
        <span dir="auto">
          {step.title}
          {isDone && <span className="sr-only"> {copy('guide.list.done')}</span>}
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
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-medium ${color}`}
    >
      {isDone ? '✓' : number}
    </span>
  );
}

function badgeColor(isDone: boolean, isCurrent: boolean): string {
  return isDone || isCurrent
    ? 'bg-[var(--hajj-accent)] text-[var(--hajj-accent-text)]'
    : 'bg-[var(--hajj-surface-deep)] text-[var(--hajj-ink)]';
}

// "Stap n van N" in the title style of the booking page's "Uw selectie". The phase bar already
// announces it, so screen readers skip this copy.
function PanelTitle({ steps, currentKey }: { steps: HajjStep[]; currentKey: string }) {
  const copy = useHajjCopy();
  const current = steps.find((step) => step.key === currentKey);
  return (
    <p aria-hidden="true" className={`${PANEL_TITLE} mb-5`}>
      {copy('guide.progress.step', { number: current?.number ?? '', count: steps.length })}
    </p>
  );
}
