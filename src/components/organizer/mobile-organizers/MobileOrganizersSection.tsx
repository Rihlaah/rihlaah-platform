'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import SectionTitle from '@/components/layout/SectionTitle';
import {
  type MobileOrganizerChange,
  MobileOrganizerRequestError,
  useChangeMobileOrganizer,
  useMobileOrganizers,
} from '@/hooks/queries/useMobileOrganizers';

import AddMobileOrganizerForm, { type NewMobileOrganizer } from './AddMobileOrganizerForm';
import MobileOrganizerTable from './MobileOrganizerTable';

import type { Translate } from '@/lib/i18n/translate';
import type { MobileOrganizer } from '@/lib/types/mobile-organizer';

function describeFailure(error: unknown, translate: Translate): string {
  if (error instanceof MobileOrganizerRequestError && error.rateLimited) {
    return translate('errors.rateLimited');
  }
  return (
    (error instanceof MobileOrganizerRequestError && error.message) || translate('errors.failed')
  );
}

// The status belongs to the person's row, so with another role on it the
// organizer is asked first.
function toStatusChange(
  person: MobileOrganizer,
  translate: Translate,
): MobileOrganizerChange | null {
  const status = person.status === 'active' ? 'inactive' : 'active';
  const confirmShared = person.otherRoles.length > 0;
  const question = status === 'inactive' ? 'confirmSharedBlock' : 'confirmSharedUnblock';
  if (confirmShared && !confirm(translate(question, { name: fullName(person) }))) {
    return null;
  }
  return { kind: 'status', userId: person.id, status, confirmShared };
}

const fullName = (person: NewMobileOrganizer) => `${person.firstName} ${person.lastName}`;

const needsConfirmation = (error: unknown) =>
  error instanceof MobileOrganizerRequestError && error.needsConfirmation;

// The person has a row that is not active: the server refuses the add until the
// organizer has confirmed it.
function useAddMobileOrganizer(
  change: ReturnType<typeof useChangeMobileOrganizer>,
  onAdded: () => void,
) {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  return (person: NewMobileOrganizer) => {
    const add = { kind: 'add', ...person } as const;
    const onError = (error: unknown) => {
      const question = () => translate('confirmInactiveAdd', { name: fullName(person) });
      if (needsConfirmation(error) && confirm(question())) {
        change.mutate({ ...add, confirmShared: true }, { onSuccess: onAdded });
      }
    };
    change.mutate(add, { onSuccess: onAdded, onError });
  };
}

function useSectionActions(organizationId: string, onAdded: () => void) {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  const change = useChangeMobileOrganizer(organizationId);
  // A refused add that only needs a confirmation is a question, not a failure.
  const asked = change.variables?.kind === 'add' && needsConfirmation(change.error);
  return {
    busy: change.isPending,
    notice: change.data?.accountPagesMissing ? translate('noAccountPages') : null,
    failure: change.error && !asked ? describeFailure(change.error, translate) : null,
    onAdd: useAddMobileOrganizer(change, onAdded),
    onToggleStatus: (person: MobileOrganizer) => {
      const next = toStatusChange(person, translate);
      if (next) {
        change.mutate(next);
      }
    },
    onRemove: (person: MobileOrganizer) => {
      if (confirm(translate('confirmRemove', { name: fullName(person) }))) {
        change.mutate({ kind: 'remove', userId: person.id });
      }
    },
  };
}

function SectionHeader({ onToggleAdd }: { onToggleAdd: () => void }) {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  return (
    <div className="mb-4 flex items-start justify-between gap-4">
      <div>
        <SectionTitle title={translate('title')} />
        <p className="mt-1 text-sm text-gray-600">{translate('intro')}</p>
      </div>
      <button
        type="button"
        onClick={onToggleAdd}
        className="shrink-0 rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
      >
        {translate('add')}
      </button>
    </div>
  );
}

function Failure({ message }: { message: string }) {
  return (
    <div role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 p-4 text-red-700">
      {message}
    </div>
  );
}

function Notice({ message }: { message: string }) {
  return (
    <div role="status" className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-4">
      {message}
    </div>
  );
}

/** Card #817: the second team section on Mijn organisatie, under "Organisatoren". */
export default function MobileOrganizersSection({ organizationId }: { organizationId: string }) {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  const [adding, setAdding] = useState(false);
  const { data: organizers, isError } = useMobileOrganizers(organizationId);
  const actions = useSectionActions(organizationId, () => setAdding(false));

  return (
    <div className="mt-8 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      {!adding && <SectionHeader onToggleAdd={() => setAdding(true)} />}
      {adding && (
        <>
          <SectionTitle title={translate('title')} />
          <AddMobileOrganizerForm
            saving={actions.busy}
            onCancel={() => setAdding(false)}
            onSubmit={actions.onAdd}
          />
        </>
      )}
      {actions.failure && <Failure message={actions.failure} />}
      {actions.notice && <Notice message={actions.notice} />}
      {isError && <Failure message={translate('loadFailed')} />}
      {organizers && organizers.length > 0 && (
        <MobileOrganizerTable
          organizationId={organizationId}
          organizers={organizers}
          {...actions}
        />
      )}
      {organizers?.length === 0 && (
        <div className="py-8 text-center text-gray-500">{translate('empty')}</div>
      )}
    </div>
  );
}
