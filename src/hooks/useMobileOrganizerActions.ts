'use client';

import { useTranslations } from 'next-intl';

import { type MobileOrganizerChange } from '@/hooks/queries/useMobileOrganizers';

import { fullName, useMobileOrganizerAdd } from './useMobileOrganizerAdd';

import type { Translate } from '@/lib/i18n/translate';
import type { MobileOrganizer } from '@/lib/types/mobile-organizer';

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

/** Block, unblock and remove of an "Organisator (app)", with the confirm questions of #817. */
export function useMobileOrganizerActions(organizationId: string, onRemoved: () => void) {
  const translate = useTranslations('organizerUsers.mobileOrganizers');
  const { change, failure } = useMobileOrganizerAdd(organizationId, () => undefined);
  return {
    busy: change.isPending,
    failure,
    removed: change.isSuccess && change.variables?.kind === 'remove',
    onToggleStatus: (person: MobileOrganizer) => {
      const next = toStatusChange(person, translate);
      if (next) {
        change.mutate(next);
      }
    },
    onRemove: (person: MobileOrganizer) => {
      if (confirm(translate('confirmRemove', { name: fullName(person) }))) {
        change.mutate({ kind: 'remove', userId: person.id }, { onSuccess: onRemoved });
      }
    },
  };
}
