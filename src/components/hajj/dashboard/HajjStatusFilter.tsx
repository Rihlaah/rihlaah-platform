'use client';

import { useTranslations } from 'next-intl';

import {
  HAJJ_REGISTRATION_STATUSES,
  type HajjRegistrationStatus,
  parseRegistrationStatus,
} from '@/lib/services/hajj-dashboard/registration-status';

import HajjFilterSelect from './HajjFilterSelect';

interface HajjStatusFilterProps {
  value: HajjRegistrationStatus | null;
  onSelect: (status: HajjRegistrationStatus | null) => void;
}

export default function HajjStatusFilter({ value, onSelect }: HajjStatusFilterProps) {
  const translate = useTranslations('hajj.dashboard');
  return (
    <HajjFilterSelect
      label={translate('filter.status')}
      allLabel={translate('filter.allStatuses')}
      value={value ?? ''}
      options={HAJJ_REGISTRATION_STATUSES.map((status) => ({
        value: status,
        label: translate(`status.${status}`),
      }))}
      onSelect={(status) => onSelect(parseRegistrationStatus(status))}
    />
  );
}
