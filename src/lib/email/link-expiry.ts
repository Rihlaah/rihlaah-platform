import type { EmailLanguage } from './email-language';

// Card #703: how long a link in a mail stays valid, written in the language of
// the mail ("over 7 dagen", "in 7 days", "binnen een uur").

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const MILLISECONDS_PER_SECOND = 1000;
const MILLISECONDS_PER_HOUR = MILLISECONDS_PER_SECOND * SECONDS_PER_MINUTE * MINUTES_PER_HOUR;
const HOURS_PER_DAY = 24;
const DAYS_THRESHOLD_HOURS = 48;
const HOURS_THRESHOLD = 2;
const MINIMUM_DAYS_LABEL = 2;

type LinkExpiry = { unit: 'days' | 'hours'; count: number } | { unit: 'soon' };

export function classifyLinkExpiry(expiresAt: string, now: Date): LinkExpiry {
  const diffHours = (new Date(expiresAt).getTime() - now.getTime()) / MILLISECONDS_PER_HOUR;

  if (diffHours >= DAYS_THRESHOLD_HOURS) {
    return {
      unit: 'days',
      count: Math.max(MINIMUM_DAYS_LABEL, Math.floor(diffHours / HOURS_PER_DAY)),
    };
  }

  const roundedHours = Math.ceil(diffHours);
  return roundedHours >= HOURS_THRESHOLD
    ? { unit: 'hours', count: roundedHours }
    : { unit: 'soon' };
}

export function linkExpiryText(
  language: EmailLanguage,
  expiresAt: string,
  now: Date = new Date(),
): string {
  const expiry = classifyLinkExpiry(expiresAt, now);
  if (expiry.unit === 'soon') {
    return language.translate('passportExpiry.whenSoon');
  }
  const key = expiry.unit === 'days' ? 'whenDays' : 'whenHours';
  return language.translate(`passportExpiry.${key}`, { count: expiry.count });
}

/**
 * The expiry text for a mail: Dutch keeps the text the caller wrote, another
 * language writes it from the raw expiry moment.
 */
export function localizedLinkExpiry(params: {
  language: EmailLanguage;
  dutchText: string | undefined;
  expiresAt: string | undefined;
}): string | undefined {
  const { language, dutchText, expiresAt } = params;
  if (language.locale === 'nl' || !expiresAt) {
    return dutchText;
  }
  return linkExpiryText(language, expiresAt);
}
