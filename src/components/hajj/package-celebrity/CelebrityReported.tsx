'use client';

import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import type { HajjPackageOpenView } from '@/lib/services/hajj-package/package-types';

/** What step 1 reported, in a few words. The customer cannot change it here. */
export default function CelebrityReported({ view }: { view: HajjPackageOpenView }) {
  const copy = useHajjPackageCopy();
  const { package_id: packageId, reported_person_count: count } = view.registration;
  const name = view.packages.find((option) => option.id === packageId)?.name;
  return (
    <>
      <p className="font-medium break-words text-[var(--hajj-ink)]">
        <bdi>{name}</bdi>
        {name && count ? ' · ' : ''}
        {count ? copy('reported.persons', { count }) : ''}
      </p>
      <p className="text-sm text-[var(--hajj-muted)]">{copy('reported.wrong')}</p>
    </>
  );
}
