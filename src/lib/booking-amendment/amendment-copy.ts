import { ONLINE_EXCEEDS_REFUNDABLE_TEXT } from './amendment-credit-form';

import type { AmendmentIssue } from '@/lib/services/booking/amendment/amendment-types';

/** Card #646: Dutch texts for the preview's warnings/errors and the API refusal codes. */

export const TRIP_LOCKED_TEXT =
  'De reis is vertrokken; boekingen kunnen niet meer gewijzigd worden';
export const BOOKING_CANCELLED_TEXT =
  'Deze boeking is geannuleerd en kan niet meer gewijzigd worden';
export const AMENDMENT_IN_PROGRESS_TEXT =
  'Er wordt op dit moment al een wijziging van deze boeking verwerkt. Probeer het over een paar minuten opnieuw.';
export const VERSION_CONFLICT_TEXT =
  'De boeking is intussen gewijzigd. De gegevens zijn opnieuw geladen; controleer de wijziging en bevestig opnieuw.';
export const PRICE_CHANGED_TEXT =
  'De prijs van deze wijziging is veranderd. Het overzicht is bijgewerkt; controleer het nieuwe totaal en bevestig opnieuw.';
export const GENERIC_AMENDMENT_ERROR = 'Er is een fout opgetreden. Probeer het later opnieuw.';

/** API refusal codes the wizard words itself; other codes show the server's `error`. */
const REFUSAL_TEXTS: Record<string, string> = {
  TRIP_DEPARTED: TRIP_LOCKED_TEXT,
  TRIP_ARCHIVED: TRIP_LOCKED_TEXT,
  BOOKING_CANCELLED: BOOKING_CANCELLED_TEXT,
  AMENDMENT_IN_PROGRESS: AMENDMENT_IN_PROGRESS_TEXT,
  VERSION_MISMATCH: VERSION_CONFLICT_TEXT,
  BOOKING_VERSION_CONFLICT: VERSION_CONFLICT_TEXT,
  PRICE_CHANGED: PRICE_CHANGED_TEXT,
  ONLINE_EXCEEDS_REFUNDABLE: ONLINE_EXCEEDS_REFUNDABLE_TEXT,
};

export function refusalText(code: string | null, serverText: string | null): string {
  return (code && REFUSAL_TEXTS[code]) || serverText || GENERIC_AMENDMENT_ERROR;
}

function personsOf(issue: AmendmentIssue): string {
  return (issue.persons ?? []).join(', ');
}

function extrasOf(issue: AmendmentIssue): string {
  return (issue.extras ?? [])
    .map((extra) => (typeof extra === 'string' ? extra : `${extra.quantity}× ${extra.name}`))
    .join(', ');
}

type IssueText = (issue: AmendmentIssue) => string;

const WARNING_TEXTS: Record<string, IssueText> = {
  ROOM_ASSIGNMENT_LOST: (issue) =>
    `De kamerindeling vervalt voor ${personsOf(issue)}. Deel ${issue.persons?.length === 1 ? 'deze persoon' : 'deze personen'} na de wijziging opnieuw in.`,
  EXTRAS_OF_REMOVED_PERSON: (issue) =>
    `Deze extra's horen bij een verwijderde persoon (${issue.person ?? ''}): ${extrasOf(issue)}.`,
  EXTRAS_EXCEED_PERSONS: () =>
    "Er zijn meer extra's per persoon geboekt dan er personen in de boeking zitten.",
  DISCOUNT_REMOVED_PAY_MORE: () => 'De korting vervalt: de pelgrim moet bijbetalen.',
  EXTRAS_NOT_IN_NEW_TRIP: (issue) =>
    `Deze extra's bestaan niet bij de nieuwe reis en vervallen: ${extrasOf(issue)}.`,
  DISCOUNT_REMOVED_NEW_TRIP: () =>
    'De kortingscode geldt niet voor de nieuwe reis; de korting vervalt.',
};

const ERROR_TEXTS: Record<string, IssueText> = {
  ROOM_TYPE_REQUIRED: (issue) => `Kies een kamertype voor ${personsOf(issue)}.`,
  ROOM_TYPE_NOT_IN_TRIP: (issue) =>
    `Het gekozen kamertype hoort niet bij de reis (${personsOf(issue)}).`,
  ROOM_PLACES_MISMATCH: (issue) =>
    `Het aantal kamerplaatsen klopt niet${issue.persons?.length ? ` (${personsOf(issue)})` : ''}.`,
  MAIN_BOOKER_REQUIRED: () => 'Kies een nieuwe hoofdboeker.',
  MAIN_BOOKER_EMAIL_REQUIRED: () => 'De hoofdboeker moet een e-mailadres hebben.',
  NO_CHANGES: () => 'Er is nog niets gewijzigd.',
  DISCOUNT_INVALID: () => 'Deze kortingscode is niet geldig.',
  DISCOUNT_EXPIRED: () => 'Deze kortingscode is verlopen.',
  DISCOUNT_EXHAUSTED: () => 'Deze kortingscode is op: hij is al het maximale aantal keer gebruikt.',
  PERSON_NOT_IN_BOOKING: () => 'Een gekozen persoon hoort niet (meer) bij deze boeking.',
  DUPLICATE_PERSON_CHANGE: () => 'Een persoon is twee keer gewijzigd.',
  PERSON_TYPE_UNKNOWN: (issue) =>
    `Het persoonstype bestaat niet bij deze reis (${personsOf(issue)}).`,
  EXTRA_NOT_AVAILABLE: (issue) =>
    `Deze extra is niet beschikbaar bij deze reis: ${extrasOf(issue)}.`,
};

export function warningText(issue: AmendmentIssue): string {
  return WARNING_TEXTS[issue.code]?.(issue) ?? `Let op (${issue.code}).`;
}

export function errorText(issue: AmendmentIssue): string {
  return (
    ERROR_TEXTS[issue.code]?.(issue) ?? `Deze wijziging kan niet worden toegepast (${issue.code}).`
  );
}

export const DISCOUNT_ERROR_CODES = ['DISCOUNT_INVALID', 'DISCOUNT_EXPIRED', 'DISCOUNT_EXHAUSTED'];

export const PRICE_SOURCE_LABELS: Record<string, string> = {
  booking: 'prijs van toen',
  current: 'huidige prijs',
};
