'use client';

import { Fragment } from 'react';
import { useTranslations } from 'next-intl';

import AirlineName from './AirlineName';

import type {
  OverviewItemView,
  OverviewLegView,
} from '@/lib/services/hajj-overview/overview-section-view';

// Codes and clock times read left to right in every language.
function Leg({ leg }: { leg: OverviewLegView }) {
  const translate = useTranslations('hajj.public.packagesOverview');
  return (
    <span className="hajj-packages__leg">
      <i>{leg.label}</i>{' '}
      <span dir="ltr">
        <b>{leg.from}</b>{' '}
        <span className="hajj-packages__arrow" aria-hidden="true">
          →
        </span>
        <span className="sr-only">{translate('to')}</span> <b>{leg.to}</b>
        {leg.plus && <sup>{leg.plus}</sup>}
      </span>
    </span>
  );
}

function FlightTimes({ times }: { times: OverviewItemView['times'] }) {
  const translate = useTranslations('hajj.public.packagesOverview');
  return (
    <div>
      <dt>{translate('times')}</dt>
      <dd className="hajj-packages__times">
        {times.map((flight, index) => (
          <div key={index} className="hajj-packages__flight">
            {times.length > 1 && (
              <strong>
                <AirlineName airline={{ name: flight.airline, logo: flight.logo }} />
              </strong>
            )}
            {flight.legs.map((leg) => (
              <Leg key={leg.label} leg={leg} />
            ))}
            {flight.note && <small>{flight.note}</small>}
          </div>
        ))}
      </dd>
    </div>
  );
}

export default function PackageFacts({ item }: { item: OverviewItemView }) {
  const translate = useTranslations('hajj.public.packagesOverview');
  return (
    <dl className="hajj-packages__facts">
      {item.stays.map((stay, index) => (
        <div key={index}>
          <dt>{stay.city}</dt>
          <dd>
            <b>{stay.hotel}</b>
            {stay.dates && <span>{stay.dates}</span>}
          </dd>
        </div>
      ))}
      {item.airlines.length > 0 && (
        <div>
          <dt>{translate('flight')}</dt>
          <dd>
            <b>
              {item.airlines.map((airline, index) => (
                <Fragment key={index}>
                  {index > 0 && ' · '}
                  <AirlineName airline={airline} />
                </Fragment>
              ))}
            </b>
          </dd>
        </div>
      )}
      {item.times.length > 0 && <FlightTimes times={item.times} />}
    </dl>
  );
}
