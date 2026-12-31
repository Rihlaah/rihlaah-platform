'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Check, Plus, UserPlus } from 'lucide-react';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import { hajjRegistrationDashboardPath } from '@/lib/utils/hajj-dashboard-paths';
import HajjDialog, { DIALOG_CANCEL, DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';
import HajjSendLinkButton from '@/components/hajj/package-request/HajjSendLinkButton';
import { type HajjAdded, useHajjAddRegistration } from '@/hooks/useHajjAddRegistration';

import HajjAddRegistrationForm from './HajjAddRegistrationForm';

export function HajjAddedDialog({ added, onClose }: { added: HajjAdded; onClose: () => void }) {
  const translate = useTranslations('hajj.dashboard.add');
  const { id, registrationNumber, email, question } = added;
  return (
    <HajjDialog
      icon={Check}
      tone="green"
      title={translate('added', { number: registrationNumber })}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={DIALOG_CANCEL}>
            {translate('close')}
          </button>
          <Link href={hajjRegistrationDashboardPath(id)} className={DIALOG_CONFIRM}>
            {translate('open')}
          </Link>
        </>
      }
    >
      <p
        role={question === 'failed' ? 'alert' : 'status'}
        className="text-gray-700"
        {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}
      >
        {translate(`question.${question}`, { email })}
      </p>
      {question === 'failed' && <HajjSendLinkButton registrationId={id} step="package_check" />}
    </HajjDialog>
  );
}

/** Closing forgets what was typed: the dialog is made anew each time it opens. */
function AddDialog({ seasonSlug, onClose }: { seasonSlug: string; onClose: () => void }) {
  const translate = useTranslations('hajj.dashboard.add');
  const formId = useId();
  const { add, sending, refusal, added } = useHajjAddRegistration(seasonSlug);
  if (added) {
    return <HajjAddedDialog added={added} onClose={onClose} />;
  }
  return (
    <HajjDialog
      icon={UserPlus}
      title={translate('title')}
      subtitle={translate('intro')}
      onClose={onClose}
      isBusy={sending}
      footer={
        <>
          <button type="button" disabled={sending} onClick={onClose} className={DIALOG_CANCEL}>
            {translate('cancel')}
          </button>
          <button type="submit" form={formId} disabled={sending} className={DIALOG_CONFIRM}>
            {translate('submit')}
          </button>
        </>
      }
    >
      <HajjAddRegistrationForm
        id={formId}
        refusal={refusal}
        onSubmit={(values, askPackage) => void add(values, askPackage)}
      />
    </HajjDialog>
  );
}

/** Card #770: the button of the list and its dialog. */
export default function HajjAddRegistration({ seasonSlug }: { seasonSlug: string }) {
  const translate = useTranslations('hajj.dashboard.add');
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-on-brand inline-flex items-center gap-2 rounded-lg bg-yellow-400 px-4 py-2 text-sm font-medium hover:bg-yellow-500"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        {translate('button')}
      </button>
      {open && <AddDialog seasonSlug={seasonSlug} onClose={() => setOpen(false)} />}
    </>
  );
}
