'use client';

import { useTranslations } from 'next-intl';

import SecureDocumentDownloadButton from '@/components/documents/SecureDocumentDownloadButton';
import SecureDocumentViewButton from '@/components/documents/SecureDocumentViewButton';

import type { HajjPotentialDetail } from '@/lib/services/hajj-potentials/potential-types';

const BUTTON_CLASS =
  'rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-60';

interface PhotoRowProps {
  potentialId: string;
  kind: 'photo' | 'passport';
  label: string;
  present: boolean;
}

function StoredActions({ potentialId, kind, label }: PhotoRowProps) {
  const translate = useTranslations('hajj.dashboard.potentials.photos');
  const lowerCaseLabel = label.toLocaleLowerCase();
  const target = { source: 'hajj_potentials', documentId: potentialId } as const;
  return (
    <>
      <SecureDocumentViewButton
        {...target}
        documentKind={kind}
        title={translate('viewTitle', { label })}
        className={BUTTON_CLASS}
      >
        {translate('view')} <span className="sr-only">{lowerCaseLabel}</span>
      </SecureDocumentViewButton>
      <SecureDocumentDownloadButton
        {...target}
        documentKind={kind}
        title={translate('downloadTitle', { document: lowerCaseLabel })}
        className={BUTTON_CLASS}
      >
        {translate('download')}
      </SecureDocumentDownloadButton>
    </>
  );
}

function PhotoRow(props: PhotoRowProps) {
  const translate = useTranslations('hajj.dashboard.potentials.photos');
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <span className="font-medium text-gray-900">{props.label}</span>
      {props.present ? (
        <span className="flex flex-wrap items-center gap-2">
          <StoredActions {...props} />
        </span>
      ) : (
        <span className="text-gray-500">{translate('missing')}</span>
      )}
    </li>
  );
}

/** Card #860: the two photos, opened through the same secure viewer as those of registrations. */
export default function HajjPotentialDocuments({ potential }: { potential: HajjPotentialDetail }) {
  const translate = useTranslations('hajj.dashboard.potentials.photos');
  return (
    <section aria-labelledby="hajj-potential-photos" className="rounded-lg bg-white p-6 shadow">
      <h2 id="hajj-potential-photos" className="mb-2 text-xl font-semibold text-gray-900">
        {translate('title')}
      </h2>
      <ul className="divide-y divide-gray-200">
        <PhotoRow
          potentialId={potential.id}
          kind="photo"
          label={translate('photo')}
          present={potential.hasPhoto}
        />
        <PhotoRow
          potentialId={potential.id}
          kind="passport"
          label={translate('passport')}
          present={potential.hasPassportCopy}
        />
      </ul>
    </section>
  );
}
