// Shared class names of the guide. Colours come from the --hajj-* variables of
// the page shell, so the Celebrity Hajj skin and the generic skin both work.

export const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)]';

// 44 px minimum tap target on touch screens.
export const TAP_TARGET = 'min-h-11';

export const PRIMARY_BUTTON = `${TAP_TARGET} ${FOCUS_RING} inline-flex items-center justify-center gap-2 rounded-[15px] bg-[var(--hajj-accent)] px-5 py-3 text-base font-medium tracking-[0.01em] text-[var(--hajj-accent-text)] transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0`;

export const SECONDARY_BUTTON = `${TAP_TARGET} ${FOCUS_RING} inline-flex items-center justify-center gap-2 rounded-[15px] border border-[var(--hajj-line)] bg-white px-5 py-3 text-base font-medium text-[var(--hajj-ink)] transition-colors hover:bg-[var(--hajj-surface-deep)]`;

export const CARD = 'rounded-[10px] bg-white shadow-[0_0_93px_10px_rgba(0,0,0,0.05)]';

// The white panel of the booking page ("Uw selectie", also "Gegevens Hoofdboeker"): white, radius 10,
// the soft checkout glow, 20 px padding on a phone and up to 50 px (70 px at the bottom) on a wide
// screen. Holds the step list on the right and the registration form in step 1.
export const PANEL_CARD =
  'rounded-[10px] bg-white p-5 shadow-[0_0_75px_-10px_rgba(0,0,0,0.07)] md:px-[30px] md:pt-[30px] md:pb-10 lg:px-[50px] lg:pt-[50px] lg:pb-[60px]';

// The dashed "Controleer je gegevens en bevestig je boeking" box of the booking page, holding the
// consent checkbox: white, radius 10, a 2 px dashed outline at 48% of the ink colour.
export const CONSENT_BOX =
  'flex min-h-11 cursor-pointer items-start gap-4 rounded-[10px] border-2 border-dashed border-[color-mix(in_srgb,var(--hajj-ink)_48%,transparent)] bg-white px-5 py-5 text-base leading-6 text-[var(--hajj-ink)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--hajj-ink)] has-[[aria-invalid=true]]:border-red-700';

// A cream block on the page (video box, requirements): the cream box of the booking page's
// "Subtotaal / Totaal", radius 10, no border.
export const CREAM_ROW = 'rounded-[10px] bg-[var(--hajj-surface)]';

// The cream info box with the round "i" of the booking page ("Op Nusuk ziet u dit als", "Let op").
export const INFO_BOX =
  'flex items-start gap-4 rounded-[10px] bg-[var(--hajj-surface-deep)] px-5 py-4 md:gap-5';

// Small gold label above a block of the step ("Dit heeft u nodig").
export const BLOCK_HEADING =
  'text-[15px] font-bold text-[var(--hajj-accent-dark)] [[data-hajj-skin=celebrity]_&]:font-medium';

// A Nusuk button name: a bordered chip in the ink colour.
export const NUSUK_CHIP =
  'inline-block rounded-md border border-[var(--hajj-accent)]/60 bg-white px-2 py-0.5 align-baseline font-sans text-[0.85em] leading-snug font-bold whitespace-nowrap text-[var(--hajj-ink)]';

// A card the way the booking page draws its persons rows: radius 10, a soft offset shadow, and a
// 13 px bar on the right edge that is transparent until the card is chosen (the bar then takes the
// accent colour). The width never shifts.
export const CHOICE_CARD =
  'rounded-[10px] border-r-[13px] border-transparent bg-white shadow-[4px_4px_93px_10px_rgba(0,0,0,0.05)]';

// A booking row ("Volwassenen / Vanaf 12 jaar"): the choice card with the content left and the
// control right. A row whose checkbox is ticked gets the accent bar, as a chosen booking row does.
export const ROW_CARD = `${CHOICE_CARD} flex items-center gap-4 py-5 pr-5 pl-6 md:py-6 md:pl-9`;
export const ROW_CARD_CHECKABLE = `${ROW_CARD} cursor-pointer has-[:checked]:border-[var(--hajj-accent)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--hajj-ink)]`;
// Title and small second line of a booking row (name 22 px medium, description muted).
export const ROW_TITLE =
  'block text-[19px] leading-tight text-[var(--hajj-ink)] md:text-[22px] font-bold [[data-hajj-skin=celebrity]_&]:font-medium';
export const ROW_TEXT = 'block text-base leading-snug text-[var(--hajj-muted)]';

// The booking page's checkbox and radio: a 24 px square with radius 8, pale while idle, solid accent
// with a light dot once chosen. Still a real input (keyboard, screen reader), drawn with
// appearance-none, and with a visible keyboard focus ring.
const GOLD_CHOICE_BASE =
  'relative h-6 w-6 shrink-0 cursor-pointer appearance-none rounded-[8px] bg-[var(--hajj-check-idle)] transition-colors checked:bg-[var(--hajj-accent)] checked:bg-[radial-gradient(circle_at_center,var(--hajj-accent-text)_0_4px,transparent_4.5px)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)] aria-[invalid=true]:outline-2 aria-[invalid=true]:outline-red-700';
export const GOLD_CHECKBOX = GOLD_CHOICE_BASE;

// The round radio of the booking details form ("De heer / Mevrouw", BookingFormFields): a 20 px
// circle with a 2 px grey border; chosen, the border and a 12 px dot take the accent colour. Only
// one of a group can be chosen, so it must not look like a checkbox.
export const GOLD_RADIO =
  'h-5 w-5 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-gray-300 bg-white transition-colors checked:border-[var(--hajj-accent)] checked:bg-[radial-gradient(circle_at_center,var(--hajj-accent)_0_6px,transparent_6.5px)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)] aria-[invalid=true]:border-red-700';
