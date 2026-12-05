// Card #683: classes of the Hajj registration form in guide step 1. Colours come from the --hajj-*
// variables the page shell sets for the organization's skin (CH or generic); the buttons are the
// guide's own (hajj-guide-styles.ts).

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)]';

export const FIELD_LABEL = 'block text-[15px] font-medium text-[var(--hajj-ink)]';
const INPUT_BASE = `${FOCUS} min-h-12 rounded-[10px] border border-[var(--hajj-line)] bg-white px-4 py-2.5 text-base text-[var(--hajj-ink)] aria-[invalid=true]:border-red-700 aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-red-700`;
export const FIELD_INPUT = `${INPUT_BASE} mt-1.5 block w-full`;
export const STEPPER_INPUT = `${INPUT_BASE} w-20 text-center`;
export const FIELD_HINT = 'mt-1 text-sm text-[var(--hajj-muted)]';
export const FIELD_ERROR = 'mt-1.5 text-sm font-medium text-red-700';
export const FIELD_WARNING =
  'rounded-[10px] border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950';
export const LINK_BUTTON = `${FOCUS} text-[15px] font-medium text-[var(--hajj-ink)] underline underline-offset-2`;
export const GRID_TWO = 'grid gap-4 md:grid-cols-2';
// A square - / + button of the co-traveller stepper: 48 px, above the 44 px touch minimum.
export const STEPPER_BUTTON = `${FOCUS} inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px] border border-[var(--hajj-line)] bg-white text-2xl leading-none text-[var(--hajj-ink)] hover:bg-[var(--hajj-surface-deep)] disabled:cursor-not-allowed disabled:opacity-40`;

/** DOM id of the input of a form field, e.g. first_name -> hajj-first_name. */
export function hajjFieldId(path: string): string {
  return `hajj-${path.replace(/\./g, '-')}`;
}

export function hajjErrorId(path: string): string {
  return `${hajjFieldId(path)}-error`;
}
