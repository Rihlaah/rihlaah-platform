'use client';

import { CHOICE_CARD } from '@/lib/utils/hajj-guide-styles';

interface CelebrityChoiceCardProps {
  label: string;
  hints: string[];
  isPressed: boolean;
  onPress: () => void;
}

const PRESSED = 'ring-2 ring-[var(--hajj-accent)] [[data-hajj-skin=celebrity]_&]:ring-0';

/** A card that is pressed; the chosen one has the gold bar on its right. */
export default function CelebrityChoiceCard(props: CelebrityChoiceCardProps) {
  const bar = props.isPressed
    ? `${PRESSED} [[data-hajj-skin=celebrity]_&]:border-[var(--hajj-accent)]`
    : '';
  return (
    <button
      type="button"
      aria-pressed={props.isPressed}
      onClick={props.onPress}
      className={`${CHOICE_CARD} flex w-full flex-col px-5 py-6 text-start md:py-[30px] md:ps-9 ${bar}`}
    >
      <span className="text-[18px] leading-[1.1] font-medium text-[var(--hajj-ink)] md:text-2xl">
        {props.label}
      </span>
      {props.hints.map((hint) => (
        <span key={hint} className="mt-1 text-base leading-6 text-[var(--hajj-muted)]">
          {hint}
        </span>
      ))}
    </button>
  );
}
