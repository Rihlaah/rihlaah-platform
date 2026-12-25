'use client';

import { newTraveller, type PackageForm } from '@/lib/services/hajj-package/page/package-form';
import { PANEL_CARD, SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_SECTION } from '@/lib/utils/hajj-landing-styles';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import TravellerCard from './TravellerCard';

const KEY_RADIX = 36;

/** A key that also names the folder of a new traveller's files. */
function newKey(): string {
  return `new-${Date.now().toString(KEY_RADIX)}-${Math.random().toString(KEY_RADIX).slice(2)}`;
}

const without = (index: number) => (form: PackageForm) => ({
  ...form,
  companions: form.companions.filter((_, position) => position !== index),
});

const withNew = (form: PackageForm) => ({
  ...form,
  companions: [...form.companions, newTraveller(newKey())],
});

/** Everyone who travels with the main applicant, up to the maximum of the season. */
export default function TravellerList() {
  const { view, form, change } = usePackageForm();
  const copy = useHajjPackageCopy();
  const maximum = view.registration.max_persons;
  const isFull = form.companions.length + 1 >= maximum;
  return (
    <section
      className={`${PANEL_CARD} flex flex-col gap-4`}
      aria-labelledby="hajj-package-travellers"
    >
      <h2 id="hajj-package-travellers" className={CARD_TITLE_SECTION}>
        {copy('travellers.title')}
      </h2>
      <p>{copy('travellers.hint', { max: maximum })}</p>
      {form.companions.map((traveller, index) => (
        <TravellerCard key={traveller.key} index={index} onRemove={() => change(without(index))} />
      ))}
      {isFull && <p>{copy('travellers.full')}</p>}
      <button
        type="button"
        className={`${SECONDARY_BUTTON} self-start disabled:cursor-not-allowed disabled:opacity-50`}
        disabled={isFull}
        onClick={() => change(withNew)}
      >
        {copy('travellers.add')}
      </button>
    </section>
  );
}
