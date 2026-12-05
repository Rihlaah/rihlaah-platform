// Card #683: classes of the Hajj registration form in guide step 1. Colours come from the --hajj-*
// variables the page shell sets for the organization's skin (CH or generic); the buttons are the
// guide's own (hajj-guide-styles.ts).

const FOCUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)]';

// Look of the booking page of the Celebrity Hajj template ("Gegevens Hoofdboeker", see
// CelebrityHolidaysHadjDetailsForm + BookingFormFields): label left (30% column) and a filled field right
// from 768 px, label above the field on phones; fields without a border, radius 8, px-4 py-3,
// placeholder grey-400. The fill is the skin's deep cream (--hajj-surface-deep).
export const FIELD_ROW = 'grid items-start gap-x-6 gap-y-1.5 md:grid-cols-[30%_1fr]';
export const FIELD_LABEL =
  'block text-base font-medium text-[var(--hajj-ink)] md:pt-3 md:text-[18px] md:leading-[27px]';
export const FIELD_CONTROL = 'flex min-w-0 flex-col';
const FIELD_FILL = 'rounded-lg border-2 border-transparent bg-[var(--hajj-surface-deep)]';
const INPUT_BASE = `${FOCUS} min-h-12 ${FIELD_FILL} px-4 py-3 text-base text-[var(--hajj-ink)] placeholder:text-gray-400 aria-[invalid=true]:border-red-700`;
export const FIELD_INPUT = `${INPUT_BASE} block w-full`;
export const STEPPER_INPUT = `${INPUT_BASE} w-20 text-center`;
export const FIELD_HINT = 'mt-1 text-sm text-[var(--hajj-muted)]';
export const FIELD_ERROR = 'mt-1.5 text-sm font-medium text-red-700';
export const FIELD_WARNING =
  'rounded-[10px] border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950';
export const LINK_BUTTON = `${FOCUS} text-[15px] font-medium text-[var(--hajj-ink)] underline underline-offset-2`;
// A square - / + button of the co-traveller stepper: 48 px, above the 44 px touch minimum.
export const STEPPER_BUTTON = `${FOCUS} inline-flex h-12 w-12 shrink-0 items-center justify-center ${FIELD_FILL} text-2xl leading-none text-[var(--hajj-ink)] hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-40`;
// The consent and the intro share the field fill.
export const FIELD_BOX = `${FIELD_FILL} px-4 py-3`;
export const RADIO_OPTION =
  'inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-base text-[var(--hajj-ink)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--hajj-ink)] rounded-md';

/** DOM id of the input of a form field, e.g. first_name -> hajj-first_name. */
export function hajjFieldId(path: string): string {
  return `hajj-${path.replace(/\./g, '-')}`;
}

export function hajjErrorId(path: string): string {
  return `${hajjFieldId(path)}-error`;
}
