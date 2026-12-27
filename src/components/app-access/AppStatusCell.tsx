'use client';

import { useTranslations } from 'next-intl';

import { appStatusLabel, noAccessLabel } from '@/lib/helpers/app-status';
import LocalDateTime from '@/components/time-zone/LocalDateTime';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { AppStatus, PilgrimAppStatus } from '@/lib/types/app-access';

const MS_PER_DAY = 86_400_000;

const BADGE_CLASSES: Record<AppStatus, string> = {
  no_access: 'bg-gray-100 text-gray-800',
  invited: 'bg-yellow-100 text-yellow-800',
  activated: 'bg-blue-100 text-blue-800',
  opened: 'bg-green-100 text-green-800',
};

export function AppStatusBadge({ status }: { status: AppStatus }) {
  const translate = useTranslations('pilgrims.appStatus');
  return (
    <span
      className={`inline-flex rounded-full px-2 text-xs leading-5 font-semibold ${BADGE_CLASSES[status]}`}
    >
      {appStatusLabel(status, translate)}
    </span>
  );
}

function daysSince(moment: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(moment).getTime()) / MS_PER_DAY));
}

function StatusDetail({ appStatus, showOpenedAt }: AppStatusCellProps) {
  const translate = useTranslations('pilgrims.appStatus');
  const locale = useAppLocale();
  if (!appStatus) {
    return null;
  }
  const { status, invitedAt, openedAt } = appStatus;
  if (status === 'no_access') {
    return <>{noAccessLabel(appStatus, translate, locale)}</>;
  }
  if (status === 'invited') {
    return invitedAt ? <>{translate('invitedAgo', { count: daysSince(invitedAt) })}</> : null;
  }
  if (status === 'activated') {
    return <>{translate('notOpened')}</>;
  }
  return showOpenedAt ? <LocalDateTime value={openedAt} /> : null;
}

export interface AppStatusCellProps {
  /** Absent while it is loading, or when it could not be read. */
  appStatus: PilgrimAppStatus | undefined;
  /** Also say when the trip was opened in the app. */
  showOpenedAt?: boolean;
}

/** Card #827: the app status of one pilgrim on one trip, with why or since when below it. */
export default function AppStatusCell(props: AppStatusCellProps) {
  const translate = useTranslations('pilgrims.appStatus');
  if (!props.appStatus) {
    return <span className="text-gray-400">-</span>;
  }
  const { status, viaName } = props.appStatus;
  return (
    <div className="flex flex-col items-start gap-1">
      <AppStatusBadge status={status} />
      <span className="text-xs text-gray-500 empty:hidden">
        <StatusDetail {...props} />
      </span>
      {viaName && (
        <span className="text-xs text-gray-500" data-ph-mask>
          {translate('via', { name: viaName })}
        </span>
      )}
    </div>
  );
}
