import { DUTCH_EMAIL_LANGUAGE } from './email-language';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: the countdown is computed once and named in the recipient's
// language (namespace `email.timeUntilTrip`); Dutch stays the default.

export type TripCountdown = { unit: 'soon' } | { unit: 'days' | 'weeks'; count: number };

const MILLISECONDS_PER_DAY = 86_400_000;
const TWO_WEEKS_IN_DAYS = 14;
const DAYS_PER_WEEK = 7;

function toLocalMidnight(date: Date): Date {
  const midnight = new Date(date);
  midnight.setHours(0, 0, 0, 0);
  return midnight;
}

function calculateDaysUntil(dateString: string): number {
  const tripDate = toLocalMidnight(new Date(dateString));
  const today = toLocalMidnight(new Date());

  return Math.ceil((tripDate.getTime() - today.getTime()) / MILLISECONDS_PER_DAY);
}

function countdownOfDays(diffDays: number): TripCountdown {
  if (!Number.isFinite(diffDays) || diffDays < 0) {
    return { unit: 'soon' };
  }
  if (diffDays < TWO_WEEKS_IN_DAYS) {
    return { unit: 'days', count: diffDays };
  }
  return { unit: 'weeks', count: Math.round(diffDays / DAYS_PER_WEEK) };
}

/** How far away the trip is: soon (past or unknown date), in days, or in weeks. */
export function tripCountdownOf(dateString: string): TripCountdown {
  return countdownOfDays(calculateDaysUntil(dateString));
}

/** "5 dagen", "3 weken", "binnenkort"; `translate` is scoped to `email`. */
export function describeTripCountdown(countdown: TripCountdown, translate: Translate): string {
  if (countdown.unit === 'soon') {
    return translate('timeUntilTrip.soon');
  }
  return translate(`timeUntilTrip.${countdown.unit}`, { count: countdown.count });
}

export function calculateTimeUntilTrip(
  dateString: string,
  translate: Translate = DUTCH_EMAIL_LANGUAGE.translate,
): string {
  return describeTripCountdown(tripCountdownOf(dateString), translate);
}
