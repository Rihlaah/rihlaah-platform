'use client';

import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';

import { type ExampleSection, type ExampleTransport, scheduleExample } from './schedule-example';

import type { TripScheduleSettings } from '@/lib/utils/trip-schedule-settings';

const TRANSPORTS: readonly ExampleTransport[] = ['bus', 'train'];

interface TransportSwitchProps {
  value: ExampleTransport;
  onChange: (transport: ExampleTransport) => void;
}

function TransportSwitch({ value, onChange }: TransportSwitchProps) {
  const translate = useTranslations('trips.settings.defaults.preview');
  return (
    <div role="group" aria-label={translate('transport')} className="mt-4 grid grid-cols-2 gap-3">
      {TRANSPORTS.map((transport) => (
        <button
          key={transport}
          type="button"
          aria-pressed={transport === value}
          onClick={() => onChange(transport)}
          className={`h-14 rounded-lg border-2 bg-white text-gray-900 focus-visible:ring-2 focus-visible:ring-yellow-500 focus-visible:outline-none ${
            transport === value ? 'border-yellow-400 font-bold' : 'border-gray-300'
          }`}
        >
          {translate(transport)}
        </button>
      ))}
    </div>
  );
}

function PreviewSection({ heading, lines }: ExampleSection) {
  const translate = useTranslations('trips.settings.defaults.preview');
  return (
    <div className="mt-6">
      <h4 className="font-bold text-amber-800">{translate(heading)}</h4>
      <ul className="mt-2 space-y-2">
        {lines.map((line) => (
          <li key={`${line.label}-${line.time}`} className="flex gap-6 text-gray-900">
            <span dir="ltr" className="w-12 shrink-0 font-bold tabular-nums">
              {line.time}
            </span>
            <span>{translate(line.label)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The example trip; it follows the values as they are typed. */
export default function SchedulePreview({ settings }: { settings: TripScheduleSettings }) {
  const translate = useTranslations('trips.settings.defaults.preview');
  const titleId = useId();
  const [transport, setTransport] = useState<ExampleTransport>('bus');
  return (
    <aside
      aria-labelledby={titleId}
      className="self-start rounded-2xl border border-yellow-200 bg-yellow-50 p-6"
    >
      <h3 id={titleId} className="text-lg font-bold text-gray-900">
        {translate('title')}
      </h3>
      <p className="text-sm text-gray-600">{translate('intro')}</p>
      <TransportSwitch value={transport} onChange={setTransport} />
      {scheduleExample(settings, transport).map((section) => (
        <PreviewSection key={section.heading} {...section} />
      ))}
    </aside>
  );
}
