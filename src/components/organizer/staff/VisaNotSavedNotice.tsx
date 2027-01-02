'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import type { VisaSaveFailure } from '@/hooks/useStaffVisaSave';

/** Replaces the form: the person exists already, so it must not be submitted again. */
export default function VisaNotSavedNotice(props: VisaSaveFailure & { listHref: string }) {
  const { pilgrimId, reason, listHref } = props;
  const translate = useTranslations('pilgrims.new.visaNotSaved');
  const router = useRouter();
  return (
    <div className="rounded-lg bg-white p-8 shadow">
      <div role="alert" className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4">
        <p className="font-medium text-red-800">{translate('title')}</p>
        <p className="mt-2 text-red-800">{reason}</p>
        <p className="mt-2 text-red-800">{translate('next')}</p>
      </div>
      <div className="flex flex-wrap justify-end gap-4">
        <button
          type="button"
          onClick={() => router.push(listHref)}
          className="rounded-lg border border-gray-300 bg-white px-6 py-2 font-medium text-gray-700 transition-colors hover:bg-gray-50"
        >
          {translate('toList')}
        </button>
        <button
          type="button"
          onClick={() => router.push(`/dashboard/organisator/pelgrims/${pilgrimId}`)}
          className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-gray-800 transition-colors hover:bg-yellow-500"
        >
          {translate('openPerson')}
        </button>
      </div>
    </div>
  );
}
