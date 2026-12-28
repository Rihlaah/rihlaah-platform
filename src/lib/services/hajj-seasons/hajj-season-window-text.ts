import { formatCalendarDate } from '@/lib/i18n/format';
import { type EnabledLocale } from '@/lib/i18n/locale-registry';

import type { Translate } from '@/lib/i18n/translate';

// Card #683: the registration window of a season as one line. The ends are Amsterdam civil time
// ("2027-04-10T18:00"); an empty end means no limit.
// Card #703: in the reader's language; `translate` is scoped to `hajjSeasons.window`.

interface RegistrationWindow {
  opensAt: string | null;
  closesAt: string | null;
}

interface WindowText {
  translate: Translate;
  locale: EnabledLocale;
}

function moment(local: string, locale: EnabledLocale): string {
  const [date, time] = local.split('T');
  return `${formatCalendarDate(date, locale)} ${time}`;
}

export function describeRegistrationWindow(
  { opensAt, closesAt }: RegistrationWindow,
  { translate, locale }: WindowText,
): string {
  if (opensAt && closesAt) {
    return translate('range', {
      opensAt: moment(opensAt, locale),
      closesAt: moment(closesAt, locale),
    });
  }
  if (opensAt) {
    return translate('from', { moment: moment(opensAt, locale) });
  }
  return closesAt
    ? translate('until', { moment: moment(closesAt, locale) })
    : translate('unlimited');
}
