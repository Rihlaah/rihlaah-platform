// Shared class names of the guide. Colours come from the --hajj-* variables of
// the page shell, so the Celebrity Hajj skin and the generic skin both work.

export const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)]';

// 44 px minimum tap target on touch screens.
export const TAP_TARGET = 'min-h-11';

export const PRIMARY_BUTTON = `${TAP_TARGET} ${FOCUS_RING} inline-flex items-center justify-center gap-2 rounded-[15px] bg-[var(--hajj-accent)] px-5 py-3 text-base font-medium tracking-[0.01em] text-[var(--hajj-accent-text)] transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0`;

export const SECONDARY_BUTTON = `${TAP_TARGET} ${FOCUS_RING} inline-flex items-center justify-center gap-2 rounded-[15px] border border-[var(--hajj-line)] bg-white px-5 py-3 text-base font-medium text-[var(--hajj-ink)] transition-colors hover:bg-[var(--hajj-surface-deep)]`;

export const CARD = 'rounded-[10px] bg-white shadow-[0_0_93px_10px_rgba(0,0,0,0.05)]';

// A white row inside the cream step card (needs, how-to steps, the Nusuk label box).
export const WHITE_ROW = 'rounded-[12px] border border-[var(--hajj-line)] bg-white';

// Small gold heading above a block of the step card ("Dit heeft u nodig").
export const BLOCK_HEADING =
  'text-[15px] font-bold text-[var(--hajj-accent-dark)] [[data-hajj-skin=celebrity]_&]:font-medium';

// A Nusuk button name: a bordered chip in the ink colour.
export const NUSUK_CHIP =
  'inline-block rounded-md border border-[var(--hajj-accent)]/60 bg-[var(--hajj-surface)] px-2 py-0.5 align-baseline font-sans text-[0.85em] leading-snug font-bold whitespace-nowrap text-[var(--hajj-ink)]';

// A card the way the booking page draws its persons rows: radius 10, a soft offset shadow, and a
// 13 px bar on the right edge that is transparent until the card is chosen (the bar then takes the
// accent colour). The width never shifts.
export const CHOICE_CARD =
  'rounded-[10px] border-r-[13px] border-transparent bg-white shadow-[4px_4px_93px_10px_rgba(0,0,0,0.05)]';

// The booking page's checkbox and radio: a 24 px square with radius 8, pale while idle, solid accent
// with a light dot once chosen. Still a real input (keyboard, screen reader), drawn with
// appearance-none, and with a visible keyboard focus ring.
const GOLD_CHOICE_BASE =
  'relative h-6 w-6 shrink-0 cursor-pointer appearance-none rounded-[8px] bg-[var(--hajj-check-idle)] transition-colors checked:bg-[var(--hajj-accent)] checked:bg-[radial-gradient(circle_at_center,var(--hajj-accent-text)_0_4px,transparent_4.5px)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)] aria-[invalid=true]:outline-2 aria-[invalid=true]:outline-red-700';
export const GOLD_CHECKBOX = GOLD_CHOICE_BASE;
export const GOLD_RADIO = GOLD_CHOICE_BASE;
