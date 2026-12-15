// Display rules for a trip time at a place (contract 2.3, "place time").
//
// A trip time keeps the clock time of the place where it happens. The view
// adds the GMT badge and, when the viewer is in another offset, a muted line
// with the viewer's own time.

import { dutchText } from '@/lib/i18n/dutch-text';

import { formatDateShortWeekday } from '../date-time';
import { dateOnlyToUtcMs } from './date-only';
import { gmtLabel } from './gmt-label';
import { instantToWallTime, wallTimeToInstant } from './wall-time';
import { getZoneOffsetMinutes, isValidTimeZone } from './zone-offset';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

const CLOCK_TIME_LENGTH = 5;

export interface PlaceTimeInput {
  /** Calendar day of the event, YYYY-MM-DD. */
  date: string;
  /** Clock time at the place, HH:mm or HH:mm:ss. */
  time: string | null | undefined;
  /** IANA zone of the place; null for old data. */
  zone: string | null | undefined;
  /** Browser zone; null until it is known. */
  deviceZone: string | null | undefined;
  /** Translator of `trips.timeZone`; Dutch when omitted. */
  translate?: Translate;
  /** Language of the date in the viewer line; Dutch when omitted. */
  locale?: EnabledLocale;
}

export interface PlaceTimeView {
  /** HH:mm at the place; '' when there is no time. */
  time: string;
  /** "GMT+3" or "GMT+3 · lokale tijd"; null without a usable zone. */
  badge: string | null;
  /** "tijdzone GMT+3", for screen readers. */
  accessibleName: string | null;
  /** "= 12:15 lokale tijd (GMT+1)", only when the viewer's offset differs. */
  localLine: string | null;
  /** The viewer's clock time (HH:mm) behind `localLine`. */
  localTime: string | null;
}

function plainView(time: string): PlaceTimeView {
  return { time, badge: null, accessibleName: null, localLine: null, localTime: null };
}

interface LocalViewInput {
  instant: Date;
  eventDate: string;
  deviceZone: string;
  translate: Translate;
  locale: EnabledLocale | undefined;
}

function buildLocalView(input: LocalViewInput): Pick<PlaceTimeView, 'localLine' | 'localTime'> {
  const { instant, eventDate, deviceZone, translate, locale } = input;
  const local = instantToWallTime(instant, deviceZone);
  const line = translate('localLine', { time: local.time, gmt: gmtLabel(deviceZone, instant) });
  const localLine =
    local.date === eventDate
      ? line
      : `${line}, ${formatDateShortWeekday(local.date, undefined, locale)}`;
  return { localLine, localTime: local.time };
}

function knownZone(zone: string | null | undefined): string | null {
  return zone && isValidTimeZone(zone) ? zone : null;
}

interface ZonedPlaceTime {
  time: string;
  date: string;
  zone: string;
  instant: Date;
  deviceZone: string | null;
  translate: Translate;
  locale: EnabledLocale | undefined;
}

function buildZonedView(context: ZonedPlaceTime): PlaceTimeView {
  const { time, date, zone, instant, deviceZone, translate, locale } = context;
  const gmt = gmtLabel(zone, instant);
  const isLocal =
    deviceZone !== null &&
    getZoneOffsetMinutes(deviceZone, instant) === getZoneOffsetMinutes(zone, instant);
  const badge = isLocal ? `${gmt}${translate('localSuffix')}` : gmt;
  const noLocalView = { localLine: null, localTime: null };
  const localView =
    deviceZone !== null && !isLocal
      ? buildLocalView({ instant, eventDate: date, deviceZone, translate, locale })
      : noLocalView;
  return { time, badge, accessibleName: translate('accessibleName', { badge }), ...localView };
}

/** Time, badge and optional viewer-time line of a trip time. */
export function describePlaceTime(input: PlaceTimeInput): PlaceTimeView {
  const time = input.time ? input.time.slice(0, CLOCK_TIME_LENGTH) : '';
  const zone = knownZone(input.zone);
  const instant = zone && input.time ? wallTimeToInstant(input.date, input.time, zone) : null;
  if (!zone || !instant) {
    return plainView(time);
  }
  const deviceZone = knownZone(input.deviceZone);
  const translate = input.translate ?? dutchText('trips.timeZone');
  return buildZonedView({
    time,
    date: input.date,
    zone,
    instant,
    deviceZone,
    translate,
    locale: input.locale,
  });
}

/**
 * Sort key of an activity: the instant of its date and time in its zone.
 * A null zone (old data) keeps today's behaviour: plain wall-time order.
 */
export function activityInstantMs(
  date: string,
  time: string | null | undefined,
  zone: string | null | undefined,
): number {
  const effectiveZone = knownZone(zone) ?? 'UTC';
  const instant = time ? wallTimeToInstant(date, time, effectiveZone) : null;
  return instant ? instant.getTime() : (dateOnlyToUtcMs(date) ?? 0);
}
