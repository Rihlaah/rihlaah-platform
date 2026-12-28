'use client';

import { useTranslations } from 'next-intl';

import { Mail } from 'lucide-react';

import type { HajjConversionResult } from '@/lib/services/hajj-conversion/conversion-types';

const WARNING = 'rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900';
const DONE = 'rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-green-900';

function FailedDocuments({ documents }: Pick<HajjConversionResult, 'documents'>) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const failed = documents.filter((document) => document.outcome === 'failed');
  if (failed.length === 0) {
    return null;
  }
  return (
    <div className={WARNING}>
      <p className="font-medium">{translate('documentsFailed')}</p>
      <ul className="list-disc ps-5">
        {failed.map((document) => (
          <li key={`${document.personId}-${document.kind}`} data-ph-mask>
            {translate('documentOf', {
              kind: translate(`kind.${document.kind}`),
              name: document.name,
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Cards #772 and #764: the documents that did not come over, and the mail about the trip. */
export default function HajjConversionNotices({ result }: { result: HajjConversionResult }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const { documents, mail, mailAddress } = result;
  return (
    <>
      <FailedDocuments documents={documents} />
      <p className={`flex gap-3 ${mail === 'sent' ? DONE : WARNING}`}>
        <Mail className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="min-w-0" data-ph-mask>
          {translate(`mail.${mail}`, { email: mailAddress ?? '' })}
        </span>
      </p>
    </>
  );
}
