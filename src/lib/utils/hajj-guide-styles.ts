// Shared class names of the guide. Colours come from the --hajj-* variables of
// the page shell, so the Celebrity Hajj skin and the generic skin both work.

export const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)]';

// 44 px minimum tap target on touch screens.
export const TAP_TARGET = 'min-h-11';

// Buttons: the booking page's ("Verder naar gegevens": rounded-xl, bold, hover opacity 90); the
// Celebrity Hajj template draws them rounded-[15px], medium and lifting on hover.
export const PRIMARY_BUTTON = `${TAP_TARGET} ${FOCUS_RING} inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--hajj-accent)] px-6 py-3 text-lg font-bold text-[var(--hajj-accent-text)] transition-transform duration-200 hover:opacity-90 [[data-hajj-skin=celebrity]_&]:rounded-[15px] [[data-hajj-skin=celebrity]_&]:px-5 [[data-hajj-skin=celebrity]_&]:text-base [[data-hajj-skin=celebrity]_&]:font-medium [[data-hajj-skin=celebrity]_&]:tracking-[0.01em] hover:[[data-hajj-skin=celebrity]_&]:-translate-y-0.5 hover:[[data-hajj-skin=celebrity]_&]:opacity-100 motion-reduce:[[data-hajj-skin=celebrity]_&]:transition-none motion-reduce:hover:[[data-hajj-skin=celebrity]_&]:translate-y-0`;

export const SECONDARY_BUTTON = `${TAP_TARGET} ${FOCUS_RING} inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--hajj-line)] bg-white px-6 py-3 text-lg font-bold text-[var(--hajj-ink)] transition-colors hover:bg-[var(--hajj-surface-deep)] [[data-hajj-skin=celebrity]_&]:rounded-[15px] [[data-hajj-skin=celebrity]_&]:px-5 [[data-hajj-skin=celebrity]_&]:text-base [[data-hajj-skin=celebrity]_&]:font-medium`;

// A soft white card (the phase bar): the booking page's persons row (rounded-2xl, hairline border,
// shadow-sm); radius 10 with a wide faint glow and no border on the Celebrity site.
export const CARD =
  'rounded-2xl border border-gray-100/50 bg-white shadow-sm [[data-hajj-skin=celebrity]_&]:rounded-[10px] [[data-hajj-skin=celebrity]_&]:border-0 [[data-hajj-skin=celebrity]_&]:shadow-[0_0_93px_10px_rgba(0,0,0,0.05)]';

// The big white panel of the booking page ("Boekingssamenvatting", "Gegevens hoofdboeker"):
// rounded-[32px], hairline border, shadow-sm, 24 px padding on a phone and 32 px from 768 px. The
// Celebrity checkout panel is radius 10 with the soft checkout glow and 20 px padding on a phone up
// to 50 px (60 px at the bottom) on a wide screen. Holds the step list on the right and the
// registration form in step 1.
export const PANEL_CARD =
  'rounded-[32px] border border-gray-100/50 bg-white p-6 shadow-sm md:p-8 [[data-hajj-skin=celebrity]_&]:rounded-[10px] [[data-hajj-skin=celebrity]_&]:border-0 [[data-hajj-skin=celebrity]_&]:p-5 [[data-hajj-skin=celebrity]_&]:shadow-[0_0_75px_-10px_rgba(0,0,0,0.07)] md:[[data-hajj-skin=celebrity]_&]:px-[30px] md:[[data-hajj-skin=celebrity]_&]:pt-[30px] md:[[data-hajj-skin=celebrity]_&]:pb-10 lg:[[data-hajj-skin=celebrity]_&]:px-[50px] lg:[[data-hajj-skin=celebrity]_&]:pt-[50px] lg:[[data-hajj-skin=celebrity]_&]:pb-[60px]';

// The dashed "Controleer je gegevens en bevestig je boeking" box of the booking page, holding the
// consent checkbox: white, radius 10, a 2 px dashed outline at 48% of the ink colour.
export const CONSENT_BOX =
  'flex min-h-11 cursor-pointer items-start gap-4 rounded-[10px] border-2 border-dashed border-[color-mix(in_srgb,var(--hajj-ink)_48%,transparent)] bg-white px-5 py-5 text-base leading-6 text-[var(--hajj-ink)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--hajj-ink)] has-[[aria-invalid=true]]:border-red-700';

// A cream block on the page (video box, requirements): the cream box of the booking page's
// "Subtotaal / Totaal", radius 10, no border.
export const CREAM_ROW =
  'rounded-xl bg-[var(--hajj-surface)] [[data-hajj-skin=celebrity]_&]:rounded-[10px]';

// The cream info box with the round "i" of the booking page ("Op Nusuk ziet u dit als", "Let op").
export const INFO_BOX =
  'flex items-start gap-4 rounded-xl bg-[var(--hajj-surface-deep)] p-6 [[data-hajj-skin=celebrity]_&]:rounded-[10px] [[data-hajj-skin=celebrity]_&]:px-5 [[data-hajj-skin=celebrity]_&]:py-4 md:[[data-hajj-skin=celebrity]_&]:gap-5';

// Small gold label above a block of the step ("Dit heeft u nodig").
export const BLOCK_HEADING =
  'text-[18px] font-bold text-[var(--hajj-ink)] [[data-hajj-skin=celebrity]_&]:text-[15px] [[data-hajj-skin=celebrity]_&]:font-medium [[data-hajj-skin=celebrity]_&]:text-[var(--hajj-accent-dark)]';

// A Nusuk button name: a bordered chip in the ink colour.
export const NUSUK_CHIP =
  'inline-block rounded-md border border-[var(--hajj-accent)]/60 bg-white px-2 py-0.5 align-baseline font-sans text-[0.85em] leading-snug font-bold whitespace-nowrap text-[var(--hajj-ink)]';

// A card the way the booking page draws its persons rows: rounded-2xl, hairline border, shadow-sm.
// A chosen card gets a 2 px ring in the button colour: the default booking page has no chosen card,
// its chosen things are the button-colour dot of a radio and the button-colour underline of the
// active tab. The Celebrity template instead draws radius 10, a soft offset shadow and a 13 px bar
// on the right edge that is transparent until the card is chosen. The width never shifts.
export const CHOICE_CARD =
  'rounded-2xl border border-gray-100/50 bg-white shadow-sm [[data-hajj-skin=celebrity]_&]:rounded-[10px] [[data-hajj-skin=celebrity]_&]:border-0 [[data-hajj-skin=celebrity]_&]:border-r-[13px] [[data-hajj-skin=celebrity]_&]:border-transparent [[data-hajj-skin=celebrity]_&]:shadow-[4px_4px_93px_10px_rgba(0,0,0,0.05)]';

// A booking row ("Volwassenen / Vanaf 12 jaar"): the choice card with the content left and the
// control right (p-6 on the booking page). A row whose checkbox is ticked gets the accent ring (the
// bar on the Celebrity site), as a chosen booking row does.
export const ROW_CARD = `${CHOICE_CARD} flex items-center gap-4 p-6 [[data-hajj-skin=celebrity]_&]:py-5 [[data-hajj-skin=celebrity]_&]:pr-5 [[data-hajj-skin=celebrity]_&]:pl-6 md:[[data-hajj-skin=celebrity]_&]:py-6 md:[[data-hajj-skin=celebrity]_&]:pl-9`;
export const ROW_CARD_CHECKABLE = `${ROW_CARD} cursor-pointer has-[:checked]:ring-2 has-[:checked]:ring-[var(--hajj-accent)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--hajj-ink)] has-[:checked]:[[data-hajj-skin=celebrity]_&]:ring-0 has-[:checked]:[[data-hajj-skin=celebrity]_&]:border-[var(--hajj-accent)]`;
// Title and small second line of a booking row (name text-2xl bold, description text-lg).
export const ROW_TITLE =
  'block text-xl leading-tight font-bold text-[var(--hajj-ink)] md:text-2xl [[data-hajj-skin=celebrity]_&]:text-[19px] md:[[data-hajj-skin=celebrity]_&]:text-[22px] [[data-hajj-skin=celebrity]_&]:font-medium';
export const ROW_TEXT =
  'block text-base leading-snug text-[var(--hajj-muted)] md:text-lg [[data-hajj-skin=celebrity]_&]:text-base md:[[data-hajj-skin=celebrity]_&]:text-base';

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
