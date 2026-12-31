'use client';

import PackageFacts from './PackageFacts';
import PackagePriceTable from './PackagePriceTable';

import type { OverviewItemView } from '@/lib/services/hajj-overview/overview-section-view';

// What opens under a row: hotels with their dates, the flight times and the price table.
export default function PackageDetail({ id, item }: { id: string; item: OverviewItemView }) {
  return (
    <div id={id} className="hajj-packages__detail">
      <PackageFacts item={item} />
      {item.rows.length > 0 && <PackagePriceTable item={item} />}
    </div>
  );
}
