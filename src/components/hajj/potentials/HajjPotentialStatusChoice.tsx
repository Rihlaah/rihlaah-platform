'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  HAJJ_POTENTIAL_STATUSES,
  type HajjPotentialDetail,
  type HajjPotentialStatus,
} from '@/lib/services/hajj-potentials/potential-types';
import LocalDateTime from '@/components/time-zone/LocalDateTime';
import { useHajjPotentialRequests } from '@/hooks/useHajjPotentialRequests';

const OPTION =
  'flex cursor-pointer items-center gap-2 rounded-full border border-gray-300 px-4 py-2 text-gray-900 has-[:checked]:border-gray-900 has-[:checked]:bg-gray-900 has-[:checked]:text-white';

function useStatusChoice(potential: HajjPotentialDetail) {
  const { send, refresh } = useHajjPotentialRequests(potential.id);
  const [chosen, setChosen] = useState<HajjPotentialStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const choose = async (status: HajjPotentialStatus) => {
    setChosen(status);
    const result = await send('PATCH', '', { status });
    setFailed(!result?.ok);
    if (result?.ok) {
      await refresh();
    }
    setChosen(null);
  };
  return { status: chosen ?? potential.status, choose, failed };
}

function Moment({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-gray-500">{label}</dt>
      <dd className="font-medium text-gray-900">
        <LocalDateTime value={value} />
      </dd>
    </div>
  );
}

/** Card #860: the status of a potential, saved as soon as it is chosen. */
export default function HajjPotentialStatusChoice({
  potential,
}: {
  potential: HajjPotentialDetail;
}) {
  const translate = useTranslations('hajj.dashboard.potentials');
  const { status, choose, failed } = useStatusChoice(potential);
  return (
    <div className="flex flex-col gap-4 rounded-lg bg-white p-6 shadow">
      <fieldset>
        <legend className="mb-2 font-semibold text-gray-900">{translate('detail.status')}</legend>
        <div className="flex flex-wrap gap-2">
          {HAJJ_POTENTIAL_STATUSES.map((option) => (
            <label key={option} className={OPTION}>
              <input
                type="radio"
                name="hajj-potential-status"
                checked={status === option}
                onChange={() => void choose(option)}
                className="accent-yellow-400"
              />
              {translate(`status.${option}`)}
            </label>
          ))}
        </div>
        {failed && (
          <p role="alert" className="mt-2 text-sm font-medium text-red-700">
            {translate('detail.statusFailed')}
          </p>
        )}
      </fieldset>
      <dl className="flex flex-wrap gap-x-10 gap-y-2">
        <Moment label={translate('detail.firstSeen')} value={potential.createdAt} />
        <Moment label={translate('detail.lastActivity')} value={potential.lastActivityAt} />
      </dl>
    </div>
  );
}
