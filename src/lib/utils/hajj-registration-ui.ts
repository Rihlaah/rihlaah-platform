// Card #683: classes of the Hajj registration wizard. Colours come from the --hajj-* variables the
// page shell sets for the organization's skin (CH or generic).

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)]';

export const FIELD_LABEL = 'block text-[15px] font-medium text-[var(--hajj-ink)]';
export const FIELD_INPUT = `${FOCUS} mt-1.5 block min-h-12 w-full rounded-[12px] border border-[var(--hajj-line)] bg-white px-4 py-2.5 text-base text-[var(--hajj-ink)] aria-[invalid=true]:border-red-700 aria-[invalid=true]:ring-1 aria-[invalid=true]:ring-red-700`;
export const FIELD_HINT = 'mt-1 text-sm text-[var(--hajj-muted)]';
export const FIELD_ERROR = 'mt-1.5 text-sm font-medium text-red-700';
export const FIELD_WARNING =
  'mt-2 rounded-[10px] border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950';
export const PRIMARY_BUTTON = `${FOCUS} inline-flex min-h-12 items-center justify-center rounded-[15px] bg-[var(--hajj-accent)] px-6 py-3 text-base font-medium text-[var(--hajj-accent-text)] disabled:cursor-not-allowed disabled:opacity-60`;
export const SECONDARY_BUTTON = `${FOCUS} inline-flex min-h-12 items-center justify-center rounded-[15px] border border-[var(--hajj-line)] bg-white px-6 py-3 text-base font-medium text-[var(--hajj-ink)] hover:bg-black/5`;
export const LINK_BUTTON = `${FOCUS} text-[15px] font-medium text-[var(--hajj-ink)] underline underline-offset-2`;
export const CARD = 'rounded-[20px] border border-[var(--hajj-line)] bg-white p-5 md:p-8';
export const SECTION_HEADING = 'text-lg font-bold text-[var(--hajj-ink)] md:text-xl';
export const STEP_HEADING =
  'text-[26px] leading-tight font-bold text-[var(--hajj-ink)] focus:outline-none md:text-[32px]';
export const GRID_TWO = 'grid gap-4 md:grid-cols-2';

/** DOM id of the input of a dotted form path, e.g. persons.1.first_name -> hajj-persons-1-first_name. */
export function hajjFieldId(path: string): string {
  return `hajj-${path.replace(/\./g, '-')}`;
}

export function hajjErrorId(path: string): string {
  return `${hajjFieldId(path)}-error`;
}
