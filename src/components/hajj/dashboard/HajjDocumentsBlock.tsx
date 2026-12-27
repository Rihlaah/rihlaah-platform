'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import HajjDocumentRow, {
  type HajjDocumentSlot,
} from '@/components/hajj/dashboard-documents/HajjDocumentRow';

import HajjOffTripBadge from './HajjOffTripBadge';

import type {
  HajjDetailPerson,
  HajjRegistrationDetail,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

interface DocumentGroup {
  id: string;
  title: string;
  isOffTrip?: boolean;
  slots: (HajjDocumentSlot & { added: string })[];
}

const PERSON_KINDS = ['photo', 'passport'] as const;

type Translate = ReturnType<typeof useTranslations<'hajj.dashboard.documents'>>;

function personGroup(
  translate: Translate,
  registrationId: string,
  { person, index }: { person: HajjDetailPerson; index: number },
): DocumentGroup {
  const name =
    `${person.firstName} ${person.lastName}`.trim() || translate('unnamed', { number: index });
  const present = { photo: person.hasPhoto, passport: person.hasPassportCopy };
  return {
    id: person.id,
    title: person.isMainApplicant ? translate('mainApplicant', { name }) : name,
    isOffTrip: person.isOffTrip,
    slots: PERSON_KINDS.map((kind) => ({
      registrationId,
      kind,
      personId: person.isMainApplicant ? undefined : person.id,
      label: translate(kind),
      present: present[kind],
      added: translate('added', { document: translate(kind).toLocaleLowerCase() }),
    })),
  };
}

function groupsOf(translate: Translate, registration: HajjRegistrationDetail): DocumentGroup[] {
  const confirmation: DocumentGroup = {
    id: 'nusuk',
    title: translate('nusukConfirmation'),
    slots: [
      {
        registrationId: registration.id,
        kind: 'nusuk_confirmation',
        label: translate('nusukConfirmation'),
        present: registration.hasNusukConfirmation,
        added: translate('confirmationAdded'),
      },
    ],
  };
  const persons = registration.persons.map((person, index) =>
    personGroup(translate, registration.id, { person, index }),
  );
  return [...persons, confirmation];
}

interface GroupProps {
  group: DocumentGroup;
  readOnly: boolean;
  adding: string | null;
  onChange: (adding: string | null, addedMessage: string | null) => void;
}

function DocumentGroupRows({ group, readOnly, adding, onChange }: GroupProps) {
  const headingId = `hajj-documents-${group.id}`;
  return (
    <section aria-labelledby={headingId} className="mt-4">
      <h3 id={headingId} className="font-semibold text-gray-900">
        {/* Every group but the Nusuk confirmation is headed by the name of a traveller. */}
        <span data-ph-mask={group.id !== 'nusuk' || undefined}>{group.title}</span>
        {group.isOffTrip && <HajjOffTripBadge />}
      </h3>
      <ul className="divide-y divide-gray-200">
        {group.slots.map(({ added, ...slot }) => {
          const key = `${group.id}:${slot.kind}`;
          return (
            <HajjDocumentRow
              key={key}
              {...slot}
              readOnly={readOnly}
              isAdding={adding === key}
              onStartAdding={() => onChange(key, null)}
              onAdded={() => onChange(null, added)}
              onCancel={() => onChange(null, null)}
            />
          );
        })}
      </ul>
    </section>
  );
}

/**
 * The documents of every traveller and the Nusuk confirmation, opened through the secure document
 * flow. Until the conversion a file can be added or replaced (cards #683, #770).
 */
export default function HajjDocumentsBlock({
  registration,
}: {
  registration: HajjRegistrationDetail;
}) {
  const translate = useTranslations('hajj.dashboard.documents');
  const [adding, setAdding] = useState<string | null>(null);
  const [addedMessage, setAddedMessage] = useState<string | null>(null);
  return (
    <section aria-labelledby="hajj-documents" className="rounded-lg bg-white p-6 shadow">
      <h2 id="hajj-documents" className="mb-2 text-xl font-semibold text-gray-900">
        {translate('title')}
      </h2>
      {groupsOf(translate, registration).map((group) => (
        <DocumentGroupRows
          key={group.id}
          group={group}
          readOnly={registration.status === 'converted'}
          adding={adding}
          onChange={(next, added) => {
            setAdding(next);
            setAddedMessage(added);
          }}
        />
      ))}
      {addedMessage && (
        <p role="status" className="mt-3 text-sm font-medium text-green-700">
          {addedMessage}
        </p>
      )}
    </section>
  );
}
