'use client';

import { companionCountOf } from '@/lib/services/hajj-package/page/package-form';
import { FIELD_WARNING } from '@/lib/utils/hajj-registration-ui';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import type { HajjPackageOpenView } from '@/lib/services/hajj-package/package-types';

/** Travellers of the pre-registration that no longer fit the number of persons of step 1. */
export default function CelebritySurplus({ view }: { view: HajjPackageOpenView }) {
  const copy = useHajjPackageCopy();
  const count = view.persons.filter((person) => person.outside_count).length;
  if (!count) {
    return null;
  }
  const persons = companionCountOf(view.registration) + 1;
  return (
    <p role="status" className={FIELD_WARNING}>
      {copy('travellers.surplus', { persons, count })}
    </p>
  );
}
