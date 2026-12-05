// Class names of the public Hajj page. Every role lists the generic skin first
// and then the Celebrity Hajj overrides, keyed on data-hajj-skin (set by the page
// shell). The Celebrity values are measured on celebrityhajj.nl, see
// .frugal-fable/683/ch-style-reference.md. Tailwind reads class names as literal
// text, so the variant prefix is repeated instead of interpolated.

export const SKIN_ATTRIBUTE = 'data-hajj-skin';
export const CELEBRITY_SKIN_ID = 'celebrity';
export const GENERIC_SKIN_ID = 'generic';

export const PAGE_CONTAINER = 'mx-auto w-full max-w-[1500px] px-5 lg:px-[50px]';
// Space above a page section: 70 px on a phone, 130 px from 768 px (site: 70 / 130-160).
export const SECTION_SPACING = 'mt-[70px] md:mt-[130px]';

// Body copy of the whole page: 16/24 on a phone, 18/27 from 768 px (generic: system leading).
export const BODY_TEXT =
  'text-base leading-6 md:text-[18px] md:leading-[27px] [[data-hajj-skin=celebrity]_&]:tracking-[-0.02em]';

// h1 of the page: site 40/44 on a phone, 70/77 from 768 px, weight 500.
export const HERO_TITLE =
  'text-[34px] leading-[1.08] font-bold tracking-[-0.02em] text-[var(--hajj-ink)] md:text-[56px] [[data-hajj-skin=celebrity]_&]:text-[40px] [[data-hajj-skin=celebrity]_&]:leading-[44px] [[data-hajj-skin=celebrity]_&]:font-medium [[data-hajj-skin=celebrity]_&]:tracking-[-0.32px] md:[[data-hajj-skin=celebrity]_&]:text-[70px] md:[[data-hajj-skin=celebrity]_&]:leading-[77px] md:[[data-hajj-skin=celebrity]_&]:tracking-[-0.36px]';

// h2 of a section: site 35/38.5 on a phone, 50/55 from 768 px, weight 400, tight tracking.
export const SECTION_TITLE =
  'text-[28px] leading-[1.1] font-bold tracking-[-0.01em] text-[var(--hajj-ink)] md:text-[40px] [[data-hajj-skin=celebrity]_&]:text-[35px] [[data-hajj-skin=celebrity]_&]:leading-[38.5px] [[data-hajj-skin=celebrity]_&]:font-normal [[data-hajj-skin=celebrity]_&]:tracking-[-1.75px] md:[[data-hajj-skin=celebrity]_&]:text-[50px] md:[[data-hajj-skin=celebrity]_&]:leading-[55px] md:[[data-hajj-skin=celebrity]_&]:tracking-[-2.5px]';

// h3 of the FAQ: site 25/27.5 on a phone, 38/41.8 from 768 px, weight 500.
export const FAQ_TITLE =
  'text-[28px] leading-[1.1] font-bold tracking-[-0.01em] text-[var(--hajj-ink)] md:text-[36px] [[data-hajj-skin=celebrity]_&]:text-[25px] [[data-hajj-skin=celebrity]_&]:leading-[27.5px] [[data-hajj-skin=celebrity]_&]:font-medium [[data-hajj-skin=celebrity]_&]:tracking-[-0.32px] md:[[data-hajj-skin=celebrity]_&]:text-[38px] md:[[data-hajj-skin=celebrity]_&]:leading-[41.8px] md:[[data-hajj-skin=celebrity]_&]:tracking-[-0.36px]';

// Title of one of the four points: site 20/30 on a phone, 32/51.84 from 768 px, weight 500.
export const POINT_TITLE =
  'text-xl leading-tight font-bold text-[var(--hajj-ink)] md:text-2xl [[data-hajj-skin=celebrity]_&]:text-[20px] [[data-hajj-skin=celebrity]_&]:leading-[30px] [[data-hajj-skin=celebrity]_&]:font-medium md:[[data-hajj-skin=celebrity]_&]:text-[32px] md:[[data-hajj-skin=celebrity]_&]:leading-[51.84px]';

// Gold sub-title of a point: site 20/22 on a phone, 26/28.6 from 768 px, weight 500, gold.
export const POINT_SUBTITLE =
  'text-base leading-snug font-bold text-[var(--hajj-accent-dark)] md:text-lg [[data-hajj-skin=celebrity]_&]:text-[20px] [[data-hajj-skin=celebrity]_&]:leading-[22px] [[data-hajj-skin=celebrity]_&]:font-medium [[data-hajj-skin=celebrity]_&]:text-[var(--hajj-accent)] md:[[data-hajj-skin=celebrity]_&]:text-[26px] md:[[data-hajj-skin=celebrity]_&]:leading-[28.6px]';

// A question of the FAQ: site 18/19.8 on a phone, 24/26.4 from 768 px, bold.
export const FAQ_QUESTION =
  'text-lg leading-snug font-bold text-[var(--hajj-ink)] md:text-xl [[data-hajj-skin=celebrity]_&]:text-[18px] [[data-hajj-skin=celebrity]_&]:leading-[19.8px] [[data-hajj-skin=celebrity]_&]:tracking-[-0.36px] md:[[data-hajj-skin=celebrity]_&]:text-[24px] md:[[data-hajj-skin=celebrity]_&]:leading-[26.4px] md:[[data-hajj-skin=celebrity]_&]:tracking-[-0.48px]';

// Smaller headings inside the guide and the photo tool: medium weight on the Celebrity site.
export const HEADING_WEIGHT = 'font-bold [[data-hajj-skin=celebrity]_&]:font-medium';

// Titles inside a card, as the booking page of the Celebrity Hajj template draws "Gegevens
// Hoofdboeker": bold, tight leading and tracking (-0.36px). Four levels in a clear order of sizes:
// step title > section title > person title > slot title. Page-level headings keep their own roles.
const CARD_TITLE_BASE = 'font-bold leading-[1.1] tracking-[-0.36px] text-[var(--hajj-ink)]';
export const CARD_TITLE_STEP = `${CARD_TITLE_BASE} text-[23px] md:text-[32px] xl:text-[40px]`;
// Title of the open guide step, on the page like the booking page's "1. Aantal personen": 26 px on
// a phone, 40 px from 768 px, the lighter weight on the Celebrity site.
export const STEP_TITLE = `${CARD_TITLE_BASE} text-[26px] md:text-[40px] [[data-hajj-skin=celebrity]_&]:font-medium`;
// Title of the step panel ("Stap 2 van 11"), as "Uw selectie" of the booking page.
export const PANEL_TITLE = `${CARD_TITLE_BASE} text-[23px] md:text-[32px] lg:text-[40px]`;
export const CARD_TITLE_SECTION = `${CARD_TITLE_BASE} text-[20px] md:text-[26px]`;
export const CARD_TITLE_PERSON = `${CARD_TITLE_BASE} text-[18px] md:text-[21px]`;
export const CARD_TITLE_SLOT = `${CARD_TITLE_BASE} text-base md:text-[17px]`;

// Soft card of the site: radius 10, a wide faint shadow, no border.
export const CARD_RADIUS = 'rounded-[10px]';
export const CARD_SHADOW = 'shadow-[0_0_93px_10px_rgba(0,0,0,0.05)]';

// Anchor of guide step 1 ("aanmelden"): the hash that opens it.
export const REGISTER_ANCHOR = '#stap-1-aanmelden';
// Anchor of guide step 2, where a booker continues after registering (the mail links here) and
// where every photo is made.
export const AFTER_REGISTRATION_ANCHOR = '#stap-2-documenten-klaarzetten';
export const PHOTO_STEP_ANCHOR = AFTER_REGISTRATION_ANCHOR;
