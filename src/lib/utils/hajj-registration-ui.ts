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
  'block text-base font-bold text-gray-700 md:pt-3 [[data-hajj-skin=celebrity]_&]:font-medium [[data-hajj-skin=celebrity]_&]:text-[var(--hajj-ink)] md:[[data-hajj-skin=celebrity]_&]:text-[18px] md:[[data-hajj-skin=celebrity]_&]:leading-[27px]';
export const FIELD_CONTROL = 'flex min-w-0 flex-col';
const FIELD_FILL = 'rounded-lg border-2 border-transparent bg-[var(--hajj-surface-deep)]';
const INPUT_BASE = `${FOCUS} min-h-12 ${FIELD_FILL} px-4 py-3 text-base text-[var(--hajj-ink)] placeholder:text-gray-400 aria-[invalid=true]:border-red-700`;
export const FIELD_INPUT = `${INPUT_BASE} block w-full`;
export const FIELD_HINT = 'mt-1 text-sm text-[var(--hajj-muted)]';
export const FIELD_ERROR = 'mt-1.5 text-sm font-medium text-red-700';
export const FIELD_WARNING =
  'rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950 [[data-hajj-skin=celebrity]_&]:rounded-[10px]';
export const LINK_BUTTON = `${FOCUS} text-[15px] font-medium text-[var(--hajj-ink)] underline underline-offset-2`;
// The number input of the booking page (Stepper in CelebrityHolidaysHadjUi): an 85 x 66 box in the
// page cream with radius 20, the number bold at 24 px on the left and the up / down chevrons stacked
// at the right edge. The input stays a real number input; its own spin buttons are hidden.
export const STEPPER_BOX =
  'relative h-[66px] w-[85px] shrink-0 select-none rounded-2xl bg-[var(--hajj-surface)] [[data-hajj-skin=celebrity]_&]:rounded-[20px] has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-[var(--hajj-ink)] has-[input[aria-invalid=true]]:outline-2 has-[input[aria-invalid=true]]:outline-red-700';
export const STEPPER_INPUT =
  'h-full w-[56px] rounded-2xl [[data-hajj-skin=celebrity]_&]:rounded-[20px] bg-transparent pl-3 text-[24px] leading-9 font-bold text-[var(--hajj-ink)] outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none';
export const STEPPER_CHEVRON = `${FOCUS} absolute right-[9px] flex h-[25px] w-[25px] items-center justify-center rounded-[8px] text-[var(--hajj-ink)] transition-opacity hover:opacity-60 disabled:cursor-not-allowed disabled:opacity-30`;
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
