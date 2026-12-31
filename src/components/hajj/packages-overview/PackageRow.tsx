'use client';

import { useTranslations } from 'next-intl';

import { ChevronDown } from 'lucide-react';

import AirlineName from './AirlineName';
import PackageDetail from './PackageDetail';
import PackageRowPrice from './PackageRowPrice';

import type { HajjPackagesTable } from '@/hooks/useHajjPackagesTable';
import type { OverviewItemView } from '@/lib/services/hajj-overview/overview-section-view';

interface RowProps {
  item: OverviewItemView;
  cities: string[];
  table: HajjPackagesTable;
}

function RowName({ item }: { item: OverviewItemView }) {
  return (
    <span className="hajj-packages__name">
      <strong>
        {item.prefix && <span className="sr-only">{item.prefix}</span>}
        {item.label}
      </strong>
      {item.pill && (
        <span className={`hajj-packages__pill hajj-packages__pill--${item.pill.tone}`}>
          {item.pill.text}
        </span>
      )}
    </span>
  );
}

// Period, hotels and airlines: the columns between the name and the price.
function RowCells({ item, cities }: { item: OverviewItemView; cities: string[] }) {
  const translate = useTranslations('hajj.public.packagesOverview');
  return (
    <>
      <span className="hajj-packages__period">
        <span className="sr-only">{translate('period')} </span>
        {item.period}
      </span>
      {cities.map((city, index) => (
        <span key={city} className="hajj-packages__cell">
          <span className="hajj-packages__label">{city} </span>
          {item.hotels[index]}
        </span>
      ))}
      <span className="hajj-packages__cell hajj-packages__airlines">
        <span className="hajj-packages__label">{translate('flight')} </span>
        <span className="hajj-packages__names">
          {item.airlines.length > 0
            ? item.airlines.map((airline, index) => (
                <span key={index}>
                  <AirlineName airline={airline} />
                </span>
              ))
            : '–'}
        </span>
      </span>
    </>
  );
}

export default function PackageRow({ item, cities, table }: RowProps) {
  const isOpen = table.isOpen(item.id);
  const detailId = `pakket-${item.id}`;
  return (
    <li className="hajj-packages__item" data-open={isOpen}>
      <button
        type="button"
        className="hajj-packages__row"
        aria-controls={detailId}
        aria-expanded={table.isReady ? isOpen : undefined}
        disabled={!table.isReady}
        onClick={() => table.toggle(item.id)}
      >
        <RowName item={item} />
        <RowCells item={item} cities={cities} />
        <PackageRowPrice prices={item.prices} room={table.room} />
        <span className="hajj-packages__chevron" aria-hidden="true">
          <ChevronDown size={20} />
        </span>
      </button>
      <PackageDetail id={detailId} item={item} />
    </li>
  );
}
