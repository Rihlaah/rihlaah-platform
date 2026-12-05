import { splitChips } from '@/lib/services/hajj/hajj-step-text';

// Text with [[Nusuk button]] markers: the markers render as dark UI chips.
export default function StepText({ text }: { text: string }) {
  return (
    <>
      {splitChips(text).map((segment, index) =>
        segment.kind === 'chip' ? (
          <kbd
            key={`${index}-${segment.value}`}
            className="mx-0.5 inline-block rounded-md bg-[var(--hajj-ink)] px-2 py-0.5 align-baseline font-sans text-[0.85em] leading-snug font-medium whitespace-nowrap text-white"
          >
            {segment.value}
          </kbd>
        ) : (
          <span key={`${index}-${segment.value}`}>{segment.value}</span>
        ),
      )}
    </>
  );
}
