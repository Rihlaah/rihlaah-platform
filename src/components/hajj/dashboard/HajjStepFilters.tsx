'use client';

import { useTranslations } from 'next-intl';

import {
  HAJJ_DETAILS_STATES,
  type HajjListFilter,
  parseDetailsState,
} from '@/lib/services/hajj-dashboard/list-filters';

import HajjFilterSelect from './HajjFilterSelect';

interface HajjStepFiltersProps {
  filter: HajjListFilter;
  onSelect: (change: Partial<HajjListFilter>) => void;
}

const REPORTED = 'yes';
const NOT_REPORTED = 'no';

function packageValueOf(reported: boolean | null): string {
  if (reported === null) {
    return '';
  }
  return reported ? REPORTED : NOT_REPORTED;
}

/** Card #830: the filters on the package check (step 1) and on the details (step 2). */
export default function HajjStepFilters({ filter, onSelect }: HajjStepFiltersProps) {
  const translate = useTranslations('hajj.dashboard');
  return (
    <>
      <HajjFilterSelect
        label={translate('steps.packageReported')}
        allLabel={translate('filter.all')}
        value={packageValueOf(filter.packageReported)}
        options={[
          { value: REPORTED, label: translate('table.yes') },
          { value: NOT_REPORTED, label: translate('table.no') },
        ]}
        onSelect={(value) => onSelect({ packageReported: value ? value === REPORTED : null })}
      />
      <HajjFilterSelect
        label={translate('steps.details')}
        allLabel={translate('filter.all')}
        value={filter.detailsState ?? ''}
        options={HAJJ_DETAILS_STATES.map((state) => ({
          value: state,
          label: translate(`steps.state.${state}`),
        }))}
        onSelect={(value) => onSelect({ detailsState: parseDetailsState(value) })}
      />
    </>
  );
}
