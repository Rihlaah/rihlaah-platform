'use client';

import { useTranslations } from 'next-intl';

import {
  type MobileOrganizerChangeResult,
  MobileOrganizerRequestError,
  useChangeMobileOrganizer,
} from '@/hooks/queries/useMobileOrganizers';

import type { NewMobileOrganizer } from '@/components/organizer/mobile-organizers/AddMobileOrganizerForm';
import type { Translate } from '@/lib/i18n/translate';

export const fullName = (person: NewMobileOrganizer) => `${person.firstName} ${person.lastName}`;

function describeFailure(error: unknown, translate: Translate): string {
  if (error instanceof MobileOrganizerRequestError && error.rateLimited) {
    return translate('errors.rateLimited');
  }
  return (
    (error instanceof MobileOrganizerRequestError && error.message) || translate('errors.failed')
  );
}

const needsConfirmation = (error: unknown) =>
  error instanceof MobileOrganizerRequestError && error.needsConfirmation;

// The person has a row that is not active: the server refuses the add until the
// organizer has confirmed it.
function useConfirmedAdd(
  change: ReturnType<typeof useChangeMobileOrganizer>,
  onAdded: (accountPagesMissing: boolean) => void,
) {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  const onSuccess = (result: MobileOrganizerChangeResult) =>
    onAdded(Boolean(result.accountPagesMissing));
  return (person: NewMobileOrganizer) => {
    const add = { kind: 'add', ...person } as const;
    const onError = (error: unknown) => {
      const question = () => translate('confirmInactiveAdd', { name: fullName(person) });
      if (needsConfirmation(error) && confirm(question())) {
        change.mutate({ ...add, confirmShared: true }, { onSuccess });
      }
    };
    change.mutate(add, { onSuccess, onError });
  };
}

/** Adding a mobile organizer, on "Mijn organisatie" and "Medewerkers" (card #817 rules). */
export function useMobileOrganizerAdd(
  organizationId: string,
  onAdded: (accountPagesMissing: boolean) => void,
) {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  const change = useChangeMobileOrganizer(organizationId);
  // A refused add that only needs a confirmation is a question, not a failure.
  const asked = change.variables?.kind === 'add' && needsConfirmation(change.error);
  return {
    change,
    notice: change.data?.accountPagesMissing ? translate('noAccountPages') : null,
    failure: change.error && !asked ? describeFailure(change.error, translate) : null,
    onAdd: useConfirmedAdd(change, onAdded),
  };
}
