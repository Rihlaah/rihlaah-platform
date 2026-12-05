// Shared class names of the guide. Colours come from the --hajj-* variables of
// the page shell, so the Celebrity Hajj skin and the generic skin both work.

export const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)]';

// 44 px minimum tap target on touch screens.
export const TAP_TARGET = 'min-h-11';

export const PRIMARY_BUTTON = `${TAP_TARGET} ${FOCUS_RING} inline-flex items-center justify-center gap-2 rounded-[15px] bg-[var(--hajj-accent)] px-5 py-3 text-base font-medium tracking-[0.01em] text-[var(--hajj-accent-text)] transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0`;

export const SECONDARY_BUTTON = `${TAP_TARGET} ${FOCUS_RING} inline-flex items-center justify-center gap-2 rounded-[15px] border border-[var(--hajj-line)] bg-white px-5 py-3 text-base font-medium text-[var(--hajj-ink)] transition-colors hover:bg-[var(--hajj-surface-deep)]`;

export const CARD = 'rounded-[10px] bg-white shadow-[0_0_93px_10px_rgba(0,0,0,0.05)]';
