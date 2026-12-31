'use client';

import { useTranslations } from 'next-intl';

import type { OverviewItemView } from '@/lib/services/hajj-overview/overview-section-view';

// The price per room type, one column per airline when there are several.
export default function PackagePriceTable({ item }: { item: OverviewItemView }) {
  const translate = useTranslations('hajj.public.packagesOverview');
  const wide = item.columns.length > 1 ? ' hajj-packages__prices--wide' : '';
  return (
    <table className={`hajj-packages__prices${wide}`}>
      <thead>
        <tr>
          <th scope="col">{translate('roomType')}</th>
          {item.columns.map((column, index) => (
            <th key={index} scope="col">
              {column.heading}
              {column.flightPrice && <small>{column.flightPrice}</small>}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {item.rows.map((row) => (
          <tr key={row.room}>
            <th scope="row">{row.label}</th>
            {row.cells.map((cell, index) => (
              <td key={index}>
                {cell ?? <span className="hajj-packages__na">{translate('unavailable')}</span>}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
