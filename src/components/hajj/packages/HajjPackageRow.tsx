import { useTranslations } from 'next-intl';

import { TriangleAlert } from 'lucide-react';

import { formatDateNumeric } from '@/lib/utils/date-time';

import type { HajjPackageActions } from '@/hooks/useHajjPackageActions';
import type { HajjPackage } from '@/lib/services/hajj-packages/hajj-package-types';
import type { ReactNode } from 'react';

// Card #765: one package in the list.

const ACTION_CLASS =
  'rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50';

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-gray-500">{label}</dt>
      <dd className="text-gray-900">{children}</dd>
    </div>
  );
}

function LinkedTrip({ trip }: { trip: HajjPackage['trip'] }) {
  const translate = useTranslations('hajjSeasons.packages');
  if (!trip) {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-amber-700">
        <TriangleAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
        {translate('noTrip')}
      </span>
    );
  }
  return (
    <>
      <bdi className="block">{trip.name}</bdi>
      <span dir="ltr" className="block text-sm text-gray-500">
        {`${formatDateNumeric(trip.startDate)} – ${formatDateNumeric(trip.endDate)}`}
      </span>
    </>
  );
}

function PackageDetails({ item }: { item: HajjPackage }) {
  const fields = useTranslations('hajjSeasons.packages.fields');
  const roomType = useTranslations('hajjSeasons.packages.roomTypes');
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {item.nusukPackageName && (
        <Detail label={fields('nusukPackageName')}>
          <bdi>{item.nusukPackageName}</bdi>
        </Detail>
      )}
      {item.category && (
        <Detail label={fields('category')}>
          <bdi>{item.category}</bdi>
        </Detail>
      )}
      <Detail label={fields('roomTypes')}>
        {item.roomTypes.map((type) => roomType(type)).join(', ')}
      </Detail>
      <Detail label={fields('trip')}>
        <LinkedTrip trip={item.trip} />
      </Detail>
    </dl>
  );
}

interface RowProps {
  item: HajjPackage;
  actions: HajjPackageActions;
  /** Opens the hotels, flights and prices of this package. */
  onOverview: () => void;
}

// A package that registrations chose can only be deactivated, never deleted.
function PackageButtons({ item, actions, onOverview }: RowProps) {
  const translate = useTranslations('hajjSeasons.packages.actions');
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" className={ACTION_CLASS} onClick={() => actions.open(item.id)}>
        {translate('edit')}
      </button>
      <button type="button" className={ACTION_CLASS} onClick={onOverview}>
        {translate('overview')}
      </button>
      <button
        type="button"
        className={ACTION_CLASS}
        disabled={actions.isChangingActive}
        onClick={() => actions.changeActive(item)}
      >
        {item.isActive ? translate('deactivate') : translate('activate')}
      </button>
      {item.registrationCount === 0 && (
        <button
          type="button"
          className={`${ACTION_CLASS} border-red-200 text-red-700 hover:bg-red-50`}
          onClick={() => actions.askDelete(item)}
        >
          {translate('delete')}
        </button>
      )}
    </div>
  );
}

export default function HajjPackageRow(props: RowProps) {
  const { item } = props;
  const translate = useTranslations('hajjSeasons.packages');
  return (
    <div className="flex flex-col gap-4 rounded-lg border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold text-gray-900">
          <bdi>{item.name}</bdi>
        </h2>
        {!item.isActive && (
          <span className="rounded-full bg-gray-100 px-3 py-1 text-sm font-medium text-gray-700">
            {translate('inactive')}
          </span>
        )}
        <span className="ms-auto text-sm text-gray-500">
          {translate('registrations', { count: item.registrationCount })}
        </span>
      </div>
      <PackageDetails item={item} />
      <PackageButtons {...props} />
    </div>
  );
}
