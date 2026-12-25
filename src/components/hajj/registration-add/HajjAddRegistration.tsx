'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { hajjRegistrationDashboardPath } from '@/lib/utils/hajj-dashboard-paths';
import HajjSendLinkButton from '@/components/hajj/package-request/HajjSendLinkButton';
import StandardModal from '@/components/modals/StandardModal';
import { useHajjAddRegistration } from '@/hooks/useHajjAddRegistration';

import HajjAddRegistrationForm from './HajjAddRegistrationForm';

import type { AddedHajjRegistration } from '@/lib/services/hajj-registration-actions/manual-add-service';

function AddedNotice({ added }: { added: AddedHajjRegistration }) {
  const translate = useTranslations('hajj.dashboard.add');
  const link = useTranslations('hajj.dashboard.packageRequest');
  return (
    <div className="flex flex-col items-start gap-3">
      <p role="status" className="font-medium text-green-700">
        {translate('added', { number: added.registrationNumber })}
      </p>
      <HajjSendLinkButton registrationId={added.id} label={link('sendLink')} />
      <Link
        href={hajjRegistrationDashboardPath(added.id)}
        className="text-sm font-medium text-gray-900 underline"
      >
        {translate('open')}
      </Link>
    </div>
  );
}

/** Card #770: the button of the list and its dialog. Closing forgets what was typed. */
export default function HajjAddRegistration({ seasonSlug }: { seasonSlug: string }) {
  const translate = useTranslations('hajj.dashboard.add');
  const [open, setOpen] = useState(false);
  const { add, reset, sending, refusal, added } = useHajjAddRegistration(seasonSlug);
  const close = () => {
    reset();
    setOpen(false);
  };
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50"
      >
        {translate('button')}
      </button>
      {open && (
        <StandardModal
          isOpen
          title={translate('title')}
          onClose={close}
          closeButtonText={translate('close')}
          showCloseX={false}
          maxWidth="md"
        >
          {added ? (
            <AddedNotice added={added} />
          ) : (
            <HajjAddRegistrationForm
              sending={sending}
              refusal={refusal}
              onSubmit={(values) => void add(values)}
            />
          )}
        </StandardModal>
      )}
    </>
  );
}
