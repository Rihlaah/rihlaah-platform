'use client';

import { useTranslations } from 'next-intl';

import AccountActivationResendButton from '@/components/organizer/AccountActivationResendButton';

import type { MobileOrganizer } from '@/lib/types/mobile-organizer';
import type { ReactNode } from 'react';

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

interface PersonProps {
  person: MobileOrganizer;
  organizationId: string;
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm font-medium text-gray-700">{label}</dt>
      <dd className="mt-1 text-gray-900">{children}</dd>
    </div>
  );
}

function Activation({ person, organizationId }: PersonProps) {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  if (person.signedIn) {
    return translate('signedIn');
  }
  return (
    <span className="flex flex-col items-start gap-2">
      {translate('invited')}
      <AccountActivationResendButton
        userId={person.id}
        organizationId={organizationId}
        knownPending
        uniformNotice={translate('resendNotice')}
      />
    </span>
  );
}

/** Name, e-mail, status and activation of one "Organisator (app)". */
export default function MobileOrganizerDetails({ person, organizationId }: PersonProps) {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  return (
    <dl data-ph-mask className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <Detail label={translate('firstName')}>
        <bdi>{person.firstName}</bdi>
      </Detail>
      <Detail label={translate('lastName')}>
        <bdi>{person.lastName}</bdi>
      </Detail>
      <Detail label={translate('email')}>
        <bdi>{person.email}</bdi>
      </Detail>
      <Detail label={translate('status')}>
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-base font-medium ${STATUS_CLASSES[person.status]}`}
        >
          {translate(STATUS_KEYS[person.status])}
        </span>
      </Detail>
      <Detail label={translate('activation')}>
        <Activation person={person} organizationId={organizationId} />
      </Detail>
    </dl>
  );
}
