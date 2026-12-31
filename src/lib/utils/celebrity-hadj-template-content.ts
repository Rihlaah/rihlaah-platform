import { textLabelKey, type TripTextItem } from '@/lib/booking-settings/trip-text-items';
import { CHH_ASSETS } from '@/components/booking/templates/CelebrityHolidaysHadjTheme';

// Card #757: the Celebrity template picks the trip's labelled texts by label. A trip without
// the labels keeps what the template always showed.

export const CHH_TEXT_LABELS = {
  checkLines: ['Periode', 'Hotelklasse', 'Vliegmaatschappij', 'Hotel Madinah', 'Hotel Mekka'],
  promotionSubtitle: 'Promotie ondertitel',
  rating: 'Beoordeling',
  flightDurationOutbound: 'Vluchtduur heen',
  flightDurationReturn: 'Vluchtduur terug',
} as const;

const LEGACY_FIELD_COUNT = 5;

/** The text of a label (matched like the dashboard does), or null when the trip has none. */
export function textByLabel(texts: TripTextItem[] | undefined, label: string): string | null {
  const wanted = textLabelKey(label);
  const found = (texts ?? []).find((item) => textLabelKey(item.label) === wanted);
  return found && found.value.trim() !== '' ? found.value : null;
}

/** The check lines of the hero: the labelled lines when any exists, else text_field_1..5. */
export function checkLinesOf(
  texts: TripTextItem[] | undefined,
  legacyConfig: Record<string, unknown> | undefined,
): string[] {
  const labelled = CHH_TEXT_LABELS.checkLines
    .map((label) => textByLabel(texts, label))
    .filter((text): text is string => text !== null);
  if (labelled.length > 0) {
    return labelled;
  }
  const legacyFields = Array.from(
    { length: LEGACY_FIELD_COUNT },
    (_, index) => legacyConfig?.[`text_field_${index + 1}`],
  );
  return legacyFields.filter((text): text is string => typeof text === 'string' && text !== '');
}

interface AirlineOfFlight {
  airline?: unknown;
  airline_ref?: { iata_code?: string | null; image_url?: string | null } | null;
}

export type AirlineLogo =
  | { kind: 'uploaded'; src: string; alt: string }
  | { kind: 'logo'; src: string; alt: string }
  | { kind: 'name'; name: string };

const SAUDIA_LOGO: AirlineLogo = {
  kind: 'logo',
  src: `${CHH_ASSETS}/logo-saudia.svg`,
  alt: 'Saudi Arabian Airlines',
};

const LOGO_BY_IATA: Record<string, AirlineLogo> = {
  SV: SAUDIA_LOGO,
  RJ: {
    kind: 'logo',
    src: `${CHH_ASSETS}/logo-royal-jordanian.jpg`,
    alt: 'Royal Jordanian',
  },
};

const HTTPS_URL = /^https:\/\//i;

/**
 * The logo of the airline of the leg shown in the flight strip: the one uploaded for the airline,
 * else the built-in file of its IATA code. An unknown code with "saudi" in the name gets the
 * Saudia logo; another name is shown as text. A flight that
 * carries no airline information at all keeps the Saudia logo, as the template always did.
 */
export function airlineLogoOf(flight: AirlineOfFlight | undefined): AirlineLogo {
  const code = flight?.airline_ref?.iata_code?.trim().toUpperCase() ?? '';
  const name = nameOf(flight);
  const uploaded = uploadedLogoOf(flight?.airline_ref?.image_url, name || code);
  return uploaded ?? builtInLogoOf(code, name);
}

function nameOf(flight: AirlineOfFlight | undefined): string {
  return typeof flight?.airline === 'string' ? flight.airline.trim() : '';
}

function builtInLogoOf(code: string, name: string): AirlineLogo {
  return LOGO_BY_IATA[code] ?? logoOfUnknownCode(code, name);
}

function uploadedLogoOf(url: string | null | undefined, alt: string): AirlineLogo | null {
  return url && HTTPS_URL.test(url) ? { kind: 'uploaded', src: url, alt } : null;
}

function logoOfUnknownCode(code: string, name: string): AirlineLogo {
  if (name === '' && code === '') {
    return SAUDIA_LOGO;
  }
  return name.toLowerCase().includes('saudi') ? SAUDIA_LOGO : { kind: 'name', name: name || code };
}

const ISO_DAY = /^(\d{4}-\d{2}-\d{2})/;

/** "2027-01-07": the live Celebrity page writes trip dates year first; other text is passed through. */
export function formatIsoTripDate(dateString: string | null): string {
  if (!dateString) {
    return '';
  }
  return ISO_DAY.exec(dateString)?.[1] ?? dateString;
}
