'use client';

import { useTranslations } from 'next-intl';

import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import AccountActivationResendButton from '@/components/organizer/AccountActivationResendButton';

import type { MobileOrganizer } from '@/lib/types/mobile-organizer';

const STATUS_CLASSES: Record<MobileOrganizer['status'], string> = {
  active: 'bg-green-100 text-green-800',
  inactive: 'bg-red-100 text-red-800',
  pending: 'bg-yellow-100 text-yellow-800',
};

const STATUS_KEYS: Record<MobileOrganizer['status'], string> = {
  active: 'statusActive',
  inactive: 'statusInactive',
  pending: 'statusPending',
};

export interface MobileOrganizerActions {
  busy: boolean;
  onToggleStatus: (person: MobileOrganizer) => void;
  onRemove: (person: MobileOrganizer) => void;
}

interface TableProps extends MobileOrganizerActions {
  organizationId: string;
  organizers: MobileOrganizer[];
}

function StatusBadge({ status }: { status: MobileOrganizer['status'] }) {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-base font-medium ${STATUS_CLASSES[status]}`}
    >
      {translate(STATUS_KEYS[status])}
    </span>
  );
}

function RowActions({ person, ...actions }: MobileOrganizerActions & { person: MobileOrganizer }) {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  return (
    <span className="inline-flex gap-2">
      <button
        type="button"
        disabled={actions.busy}
        onClick={() => actions.onToggleStatus(person)}
        className="rounded border border-gray-300 px-3 py-1 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
      >
        {person.status === 'active' ? translate('block') : translate('unblock')}
      </button>
      <button
        type="button"
        disabled={actions.busy}
        onClick={() => actions.onRemove(person)}
        className="rounded border border-red-300 px-3 py-1 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
      >
        {translate('remove')}
      </button>
    </span>
  );
}

export default function MobileOrganizerTable({
  organizationId,
  organizers,
  ...actions
}: TableProps) {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  const columns: Column<MobileOrganizer>[] = [
    {
      header: translate('label'),
      render: (person) => <bdi>{`${person.firstName} ${person.lastName}`}</bdi>,
    },
    { header: translate('email'), render: (person) => <bdi>{person.email}</bdi> },
    { header: translate('status'), render: (person) => <StatusBadge status={person.status} /> },
    {
      header: translate('activation'),
      render: (person) =>
        person.signedIn ? (
          translate('signedIn')
        ) : (
          <span className="inline-flex flex-col items-start gap-1">
            {translate('invited')}
            <AccountActivationResendButton
              userId={person.id}
              organizationId={organizationId}
              knownPending
              uniformNotice={translate('resendNotice')}
            />
          </span>
        ),
    },
    {
      header: translate('actions'),
      render: (person) => <RowActions person={person} {...actions} />,
    },
  ];
  return <DashboardTable maskRows showActionColumn={false} columns={columns} data={organizers} />;
}
