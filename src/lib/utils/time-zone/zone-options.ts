// The zone list of the "Tijdzone" select (contract 2.4): curated zones with
// Dutch names first, then every IANA zone the runtime knows, labelled
// "GMT+3 (Plaats)" with the offset on the date of the form.

import { dutchText } from '@/lib/i18n/dutch-text';
import { intlTagOf } from '@/lib/i18n/locale-registry';

import { formatGmtOffset } from './gmt-label';
import { isStorableTimeZone } from './storable-time-zone';
import { getZoneOffsetMinutes, isValidTimeZone } from './zone-offset';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

const DEFAULT_LOCALE: EnabledLocale = 'nl';

/** Translator of the `trips.timeZone` catalog group; Dutch when not given. */
export type TimeZoneTranslate = Translate;

export interface CuratedTimeZone {
  zone: string;
  place: string;
}

export const CURATED_TIME_ZONES: ReadonlyArray<CuratedTimeZone> = [
  { zone: 'Europe/Amsterdam', place: 'Nederland' },
  { zone: 'Asia/Riyadh', place: 'Saudi-Arabië' },
  { zone: 'Europe/Brussels', place: 'België' },
  { zone: 'Europe/Berlin', place: 'Duitsland' },
  { zone: 'Europe/Paris', place: 'Frankrijk' },
  { zone: 'Europe/London', place: 'Verenigd Koninkrijk' },
  { zone: 'Europe/Madrid', place: 'Spanje' },
  { zone: 'Europe/Rome', place: 'Italië' },
  { zone: 'Europe/Vienna', place: 'Oostenrijk' },
  { zone: 'Europe/Zurich', place: 'Zwitserland' },
  { zone: 'Europe/Stockholm', place: 'Zweden' },
  { zone: 'Europe/Oslo', place: 'Noorwegen' },
  { zone: 'Europe/Copenhagen', place: 'Denemarken' },
  { zone: 'Europe/Istanbul', place: 'Turkije' },
  { zone: 'Africa/Casablanca', place: 'Marokko' },
  { zone: 'Africa/Algiers', place: 'Algerije' },
  { zone: 'Africa/Tunis', place: 'Tunesië' },
  { zone: 'Africa/Cairo', place: 'Egypte' },
  { zone: 'Asia/Dubai', place: 'Verenigde Arabische Emiraten' },
  { zone: 'Asia/Qatar', place: 'Qatar' },
  { zone: 'Asia/Kuwait', place: 'Koeweit' },
  { zone: 'Asia/Amman', place: 'Jordanië' },
  { zone: 'Asia/Karachi', place: 'Pakistan' },
  { zone: 'Asia/Kolkata', place: 'India' },
  { zone: 'Asia/Jakarta', place: 'Indonesië (west)' },
  { zone: 'Asia/Kuala_Lumpur', place: 'Maleisië' },
  { zone: 'America/Paramaribo', place: 'Suriname' },
  { zone: 'America/New_York', place: 'Verenigde Staten (oost)' },
];

// Extra words an organiser may type for a zone: the pilgrimage cities all
// run on the Saudi zone, which is only listed under "Saudi-Arabië".
const SEARCH_KEYWORDS: ReadonlyMap<string, string> = new Map([
  ['Asia/Riyadh', 'mekka makkah mecca medina madinah jeddah jedda riyad مكة المدينة جدة الرياض'],
]);

// Runtime names that duplicate a curated zone under an older name.
const CURATED_ALIASES: ReadonlySet<string> = new Set(['Asia/Calcutta']);

const CURATED_ZONES: ReadonlySet<string> = new Set(CURATED_TIME_ZONES.map((entry) => entry.zone));

export interface TimeZoneOption {
  /** IANA zone name, the value that is stored. */
  value: string;
  place: string;
  offsetMinutes: number;
  /** "GMT+3" at the instant the options were built for. */
  gmt: string;
  /** "GMT+3 (Saudi-Arabië)", plus " · lokale tijd" for the device zone. */
  label: string;
  isDevice: boolean;
}

export interface BuildTimeZoneOptionsInput {
  /** Zone of the browser, null while it is not known (server render). */
  deviceZone: string | null;
  /** Instant whose offsets label the options: the date of the form. */
  instant: Date;
  /** Zones that must stay selectable although the runtime list lacks them (a stored value). */
  includeZones?: ReadonlyArray<string>;
  /** Translator of `trips.timeZone`; Dutch when omitted. */
  translate?: TimeZoneTranslate;
  /** Language of the sort order; Dutch when omitted. */
  locale?: EnabledLocale;
}

function readableSegment(segment: string): string {
  return segment.replaceAll('_', ' ');
}

/** Catalog key of the name of a curated zone: "Asia/Riyadh" -> "places.Asia_Riyadh". */
function curatedPlaceKey(zone: string): string {
  return `places.${zone.replaceAll('/', '_')}`;
}

/**
 * Name of a curated zone in the reader's language (Dutch by default), otherwise
 * the city as the zone database spells it: "America/Sao_Paulo" -> "Sao Paulo".
 * A zone with a region in between keeps it, so the city is not bare:
 * "America/North_Dakota/Center" -> "Center, North Dakota".
 */
export function zonePlaceName(
  zone: string,
  translate: TimeZoneTranslate = dutchText('trips.timeZone'),
): string {
  if (CURATED_ZONES.has(zone)) {
    return translate(curatedPlaceKey(zone));
  }
  const [, ...path] = zone.split('/');
  const city = readableSegment(path.at(-1) ?? zone);
  return path.length > 1 ? `${city}, ${readableSegment(path[0])}` : city;
}

function runtimeTimeZones(): string[] {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return [];
  }
}

interface OptionContext {
  instant: Date;
  deviceZone: string | null;
  translate: TimeZoneTranslate;
}

function toOption(zone: string, { instant, deviceZone, translate }: OptionContext): TimeZoneOption {
  const place = zonePlaceName(zone, translate);
  const offsetMinutes = getZoneOffsetMinutes(zone, instant);
  const gmt = formatGmtOffset(offsetMinutes);
  const isDevice = zone === deviceZone;
  const label = `${gmt} (${place})${isDevice ? translate('localSuffix') : ''}`;
  return { value: zone, place, offsetMinutes, gmt, label, isDevice };
}

function compareByOffsetThenPlace(
  first: TimeZoneOption,
  second: TimeZoneOption,
  locale: EnabledLocale,
): number {
  return (
    first.offsetMinutes - second.offsetMinutes ||
    first.place.localeCompare(second.place, intlTagOf(locale), { sensitivity: 'base' })
  );
}

function otherRuntimeZones(known: ReadonlySet<string>): string[] {
  return runtimeTimeZones().filter(
    (zone) => !known.has(zone) && !CURATED_ALIASES.has(zone) && isStorableTimeZone(zone),
  );
}

/**
 * Options in display order: the device zone first when it is not curated, then
 * the curated zones, then every other runtime zone by offset and place.
 */
export function buildTimeZoneOptions(input: BuildTimeZoneOptionsInput): TimeZoneOption[] {
  const { instant, includeZones = [], locale = DEFAULT_LOCALE } = input;
  const translate = input.translate ?? dutchText('trips.timeZone');
  const deviceZone = isStorableTimeZone(input.deviceZone) ? input.deviceZone : null;
  const context: OptionContext = { instant, deviceZone, translate };
  const curated = CURATED_TIME_ZONES.map((entry) => entry.zone);
  const leading = deviceZone && !CURATED_ZONES.has(deviceZone) ? [deviceZone] : [];
  const placed = new Set([...leading, ...curated]);

  const rest = otherRuntimeZones(placed)
    .map((zone) => toOption(zone, context))
    .sort((first, second) => compareByOffsetThenPlace(first, second, locale));
  rest.forEach((option) => placed.add(option.value));
  const extra = includeZones.filter((zone) => !placed.has(zone) && isValidTimeZone(zone));

  return [...leading, ...curated, ...rest.map((option) => option.value), ...new Set(extra)].map(
    (zone) => toOption(zone, context),
  );
}

const OFFSET_QUERY_PATTERN = /^(?:gmt|utc)?\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?$/i;
const MINUTES_PER_HOUR = 60;

function parseOffsetQuery(query: string): number | null {
  const match = OFFSET_QUERY_PATTERN.exec(query);
  if (!match) {
    return null;
  }
  const total = Number(match[2]) * MINUTES_PER_HOUR + Number(match[3] ?? 0);
  return match[1] === '-' ? -total : total;
}

function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

function searchableText(option: TimeZoneOption): string {
  const keywords = SEARCH_KEYWORDS.get(option.value) ?? '';
  return normalizeSearchText(`${option.place} ${option.value} ${option.gmt} ${keywords}`);
}

/** Options matching a search by place, zone name, "GMT+3" or "+3"; everything for an empty query. */
export function filterTimeZoneOptions(
  options: ReadonlyArray<TimeZoneOption>,
  query: string,
): TimeZoneOption[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return [...options];
  }
  const offsetQuery = parseOffsetQuery(trimmed);
  if (offsetQuery !== null) {
    return options.filter((option) => option.offsetMinutes === offsetQuery);
  }
  const needle = normalizeSearchText(trimmed);
  return options.filter((option) => searchableText(option).includes(needle));
}
