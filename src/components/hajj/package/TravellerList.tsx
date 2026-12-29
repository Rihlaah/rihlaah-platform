'use client';

import { companionCountOf } from '@/lib/services/hajj-package/page/package-form';
import { PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_SECTION } from '@/lib/utils/hajj-landing-styles';
import { FIELD_WARNING } from '@/lib/utils/hajj-registration-ui';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import TravellerCard from './TravellerCard';

/** Card #764: stored companions that no longer fit the reported number. */
function SurplusNotice() {
  const { view } = usePackageForm();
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

/** Card #764: everyone the customer said travels along: one card each, no more and no fewer. */
export default function TravellerList() {
  const { form } = usePackageForm();
  const copy = useHajjPackageCopy();
  const count = form.companions.length;
  if (!count) {
    return <SurplusNotice />;
  }
  return (
    <section
      className={`${PANEL_CARD} flex flex-col gap-4`}
      aria-labelledby="hajj-package-travellers"
    >
      <h2 id="hajj-package-travellers" className={CARD_TITLE_SECTION}>
        {copy('travellers.title', { count })}
      </h2>
      <p>{copy('travellers.hint', { persons: count + 1, count })}</p>
      <p className="text-sm">{copy('reported.wrong')}</p>
      <SurplusNotice />
      {form.companions.map((traveller, index) => (
        <TravellerCard key={traveller.key} index={index} />
      ))}
    </section>
  );
}
