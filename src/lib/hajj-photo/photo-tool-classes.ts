// Card #683: the look of the photo tool. Only neutral Tailwind plus CSS variables, so the Celebrity Hajj
// skin (set by the page shell) and a generic page both work: a skin sets --hajj-accent, --hajj-accent-text,
// --hajj-ink, --hajj-muted, --hajj-line, --hajj-surface; without them the neutral fallbacks apply.

export const INK = 'text-[color:var(--hajj-ink,#1f2937)]';
export const MUTED = 'text-[color:var(--hajj-muted,#6b7280)]';

const BUTTON_BASE =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl px-4 py-2 text-base font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--hajj-accent,#1f2937)] disabled:opacity-50 [[data-hajj-skin=celebrity]_&]:rounded-[10px] [[data-hajj-skin=celebrity]_&]:font-medium';

export const PRIMARY_BUTTON = `${BUTTON_BASE} bg-[color:var(--hajj-accent,#1f2937)] text-[color:var(--hajj-accent-text,#ffffff)] hover:opacity-90`;
export const SECONDARY_BUTTON = `${BUTTON_BASE} border border-[color:var(--hajj-line,#d1d5db)] bg-[color:var(--hajj-surface,#ffffff)] text-[color:var(--hajj-ink,#1f2937)] hover:bg-black/5`;
export const CARD = 'rounded-2xl bg-white p-4 md:p-6 [[data-hajj-skin=celebrity]_&]:rounded-[10px]';
export const ERROR_TEXT = 'text-sm font-medium text-red-700';
export const WARNING_BOX =
  'rounded-xl border border-amber-400 bg-amber-50 px-3 py-2 text-sm text-amber-900 [[data-hajj-skin=celebrity]_&]:rounded-[10px]';
