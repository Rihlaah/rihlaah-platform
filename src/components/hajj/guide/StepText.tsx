import { splitChips } from '@/lib/services/hajj/hajj-step-text';
import { NUSUK_CHIP } from '@/lib/utils/hajj-guide-styles';

// Text with [[Nusuk button]] markers: the markers render as bordered chips.
export default function StepText({ text }: { text: string }) {
  return (
    <>
      {splitChips(text).map((segment, index) =>
        segment.kind === 'chip' ? (
          <kbd key={`${index}-${segment.value}`} dir="ltr" className={`mx-0.5 ${NUSUK_CHIP}`}>
            {segment.value}
          </kbd>
        ) : (
          <span key={`${index}-${segment.value}`}>{segment.value}</span>
        ),
      )}
    </>
  );
}
