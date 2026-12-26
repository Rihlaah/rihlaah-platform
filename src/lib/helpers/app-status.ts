import { formatCalendarDate } from '@/lib/i18n/format';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type { AppStatus, NoAccessReason, PilgrimAppStatus } from '@/lib/types/app-access';

// Cards #826 and #827: the words for app access, with a translator of `pilgrims.appStatus`.

export const APP_STATUSES: readonly AppStatus[] = ['no_access', 'invited', 'activated', 'opened'];

export const NO_ACCESS_REASONS: readonly NoAccessReason[] = [
  'too_early',
  'deposit_open',
  'profile_open',
  'mail_pending',
  'switched_off',
  'off',
  'booking_cancelled',
  'ended',
];

export function appStatusLabel(status: AppStatus, translate: Translate): string {
  return translate(`status.${status}`);
}

export function noAccessLabel(
  { reason, accessFrom }: Pick<PilgrimAppStatus, 'reason' | 'accessFrom'>,
  translate: Translate,
  locale: EnabledLocale,
): string {
  if (reason === 'too_early') {
    return accessFrom
      ? translate('accessFrom', { date: formatCalendarDate(accessFrom, locale) })
      : translate('reason.too_early');
  }
  return reason ? translate(`reason.${reason}`) : '';
}

export interface PilgrimAccess {
  /** Access to at least one trip: a link to activate the account is useful. */
  hasAccess: boolean;
  /** The same, or only because somebody switched the account off by hand. */
  canSwitchOn: boolean;
  /** The trip whose reason says why there is no access; null without any trip. */
  blocking: PilgrimAppStatus | null;
}

const givesAccess = ({ reason }: PilgrimAppStatus) => reason === null || reason === 'mail_pending';

/** Whether a pilgrim has access to any of their trips. */
export function pilgrimAccessOf(statuses: readonly PilgrimAppStatus[]): PilgrimAccess {
  const hasAccess = statuses.some(givesAccess);
  const blocked = NO_ACCESS_REASONS.map((reason) =>
    statuses.find((status) => status.reason === reason),
  ).find((status) => status !== undefined);
  return {
    hasAccess,
    canSwitchOn: hasAccess || statuses.some(({ reason }) => reason === 'switched_off'),
    blocking: hasAccess ? null : (blocked ?? null),
  };
}

export type AppStatusTotals = Record<AppStatus, number>;

export function countAppStatuses(statuses: readonly PilgrimAppStatus[]): AppStatusTotals {
  const totals: AppStatusTotals = { no_access: 0, invited: 0, activated: 0, opened: 0 };
  for (const { status } of statuses) {
    totals[status] += 1;
  }
  return totals;
}
