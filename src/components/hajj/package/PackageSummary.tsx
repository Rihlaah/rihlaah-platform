'use client';

import { personName } from '@/lib/services/hajj-package/page/package-missing';
import { PANEL_CARD, SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_SECTION } from '@/lib/utils/hajj-landing-styles';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import { roomTypeOption } from './PersonFields';

import type { HajjPackageOpenView } from '@/lib/services/hajj-package/package-types';
import type { ReactNode } from 'react';

/** The people of the registration, each with their own room type when they differ. */
function useSummaryRows(view: HajjPackageOpenView): [string, ReactNode][] {
  const copy = useHajjPackageCopy();
  const { registration, persons, packages } = view;
  const roomName = (roomType: string) =>
    roomTypeOption(roomType, (count) => copy('rooms.type', { count })).label;
  const people = persons.map((person) => ({
    id: person.id,
    name: personName(person, copy('summary.you')),
    room: person.room_type ? roomName(person.room_type) : null,
    // How a traveller gets into the app; the main applicant is the account.
    signIn: person.is_main_applicant ? null : person.email || copy('summary.linked'),
  }));
  return [
    [
      copy('summary.package'),
      packages.find((option) => option.id === registration.package_id)?.name,
    ],
    [copy('summary.room'), registration.room_type ? roomName(registration.room_type) : null],
    [copy('summary.reference'), registration.nusuk_reference],
    [
      copy('summary.confirmation'),
      copy(registration.has_nusuk_confirmation ? 'summary.received' : 'summary.notYet'),
    ],
    [
      copy('summary.travellers'),
      <ul key="people">
        {people.map((person) => (
          <li key={person.id}>
            <bdi>{person.name}</bdi>
            {person.room && ` (${person.room})`}
            {person.signIn && (
              <span className="block text-sm">
                <bdi>{person.signIn}</bdi>
              </span>
            )}
          </li>
        ))}
      </ul>,
    ],
  ];
}

export default function PackageSummary({
  view,
  onEdit,
}: {
  view: HajjPackageOpenView;
  onEdit: () => void;
}) {
  const copy = useHajjPackageCopy();
  const rows = useSummaryRows(view).filter(([, value]) => value);
  return (
    <section className={`${PANEL_CARD} flex flex-col gap-4`} aria-labelledby="hajj-package-summary">
      <h2 id="hajj-package-summary" className={CARD_TITLE_SECTION}>
        {copy('summary.title')}
      </h2>
      <dl className="grid gap-x-6 gap-y-2 md:grid-cols-[30%_1fr]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="font-bold">{label}</dt>
            <dd className="min-w-0 break-words text-[var(--hajj-ink)]">{value}</dd>
          </div>
        ))}
      </dl>
      <button type="button" className={`${SECONDARY_BUTTON} self-start`} onClick={onEdit}>
        {copy(view.registration.details_submitted_at ? 'summary.edit' : 'summary.continue')}
      </button>
    </section>
  );
}
