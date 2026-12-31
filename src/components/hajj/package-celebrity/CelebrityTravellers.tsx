'use client';

import { CH_SECTION_TITLE } from '@/lib/utils/celebrity-package-styles';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import CelebritySurplus from './CelebritySurplus';
import CelebrityTraveller from './CelebrityTraveller';

/** Everyone the customer said travels along. */
export default function CelebrityTravellers() {
  const { view, form } = usePackageForm();
  const copy = useHajjPackageCopy();
  const count = form.companions.length;
  if (!count) {
    return <CelebritySurplus view={view} />;
  }
  return (
    <section className="flex flex-col gap-6" aria-labelledby="hajj-package-travellers">
      <div>
        <h2 id="hajj-package-travellers" className={CH_SECTION_TITLE}>
          {copy('travellers.title', { count })}
        </h2>
        <p className="mt-2">{copy('travellers.hint', { persons: count + 1, count })}</p>
      </div>
      <CelebritySurplus view={view} />
      {form.companions.map((traveller, index) => (
        <CelebrityTraveller key={traveller.key} index={index} />
      ))}
    </section>
  );
}
