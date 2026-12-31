'use client';

import { useTranslations } from 'next-intl';

import type { OverviewPriceView } from '@/lib/services/hajj-overview/overview-section-view';

// The price of a row, for every room type; only the chosen one is shown.

function Price({ price }: { price: OverviewPriceView }) {
  const translate = useTranslations('hajj.public.packagesOverview');
  if (price.text === null) {
    return <span className="hajj-packages__na">{translate('unavailable')}</span>;
  }
  return (
    <>
      {price.from && <span className="hajj-packages__from">{translate('from')} </span>}
      <b>{price.text}</b>
    </>
  );
}

export default function PackageRowPrice(props: {
  prices: OverviewPriceView[];
  room: string | null;
}) {
  const translate = useTranslations('hajj.public.packagesOverview');
  return (
    <span className="hajj-packages__price">
      {props.prices.length === 0 && (
        <span className="hajj-packages__na">{translate('unavailable')}</span>
      )}
      {props.prices.map((price) => (
        <span key={price.room} hidden={price.room !== props.room}>
          <span className="sr-only">{translate('priceFor', { room: price.roomName })} </span>
          <Price price={price} />
        </span>
      ))}
    </span>
  );
}
