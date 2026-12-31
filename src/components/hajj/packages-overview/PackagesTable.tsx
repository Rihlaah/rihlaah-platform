'use client';

import { useTranslations } from 'next-intl';

import { useHajjPackagesTable } from '@/hooks/useHajjPackagesTable';

import PackageControls from './PackageControls';
import PackageRow from './PackageRow';

import type { OverviewSectionView } from '@/lib/services/hajj-overview/overview-section-view';
import type { CSSProperties } from 'react';

// One column per city, between the period and the flight.
function cityColumns(cities: string[]): CSSProperties {
  const columns = cities.map(() => 'minmax(0, 1.15fr)').join(' ');
  return { '--hajj-package-cities': columns } as CSSProperties;
}

// The column titles of the wide layout; a row names its own values for screen readers.
function TableHead({ cities }: { cities: string[] }) {
  const translate = useTranslations('hajj.public.packagesOverview');
  return (
    <div className="hajj-packages__row hajj-packages__row--head" aria-hidden="true">
      <span>{translate('package')}</span>
      <span>{translate('period')}</span>
      {cities.map((city) => (
        <span key={city}>{city}</span>
      ))}
      <span>{translate('flight')}</span>
      <span className="hajj-packages__price">{translate('price')}</span>
      <span />
    </div>
  );
}

export default function PackagesTable({ view }: { view: OverviewSectionView }) {
  const table = useHajjPackagesTable(view);
  return (
    <div style={cityColumns(view.cities)}>
      <PackageControls roomTypes={view.roomTypes} table={table} />
      <div className="hajj-packages__panel">
        <TableHead cities={view.cities} />
        <ul>
          {table.items.map((item) => (
            <PackageRow key={item.id} item={item} cities={view.cities} table={table} />
          ))}
        </ul>
      </div>
    </div>
  );
}
