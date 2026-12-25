'use client';

import { setNoEmail } from '@/lib/services/hajj-package/page/package-form';
import { GOLD_CHECKBOX } from '@/lib/utils/hajj-guide-styles';
import { FIELD_HINT, hajjFieldId, RADIO_OPTION } from '@/lib/utils/hajj-registration-ui';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import { PackageInput } from './PackageFields';

/** An adult without an address of their own says so; the app then shows them to the applicant. */
function NoEmailChoice({ index }: { index: number }) {
  const { form, change } = usePackageForm();
  const copy = useHajjPackageCopy();
  const hintId = `${hajjFieldId(`companions.${index}.no_email`)}-hint`;
  return (
    <div className="mt-2">
      <label className={RADIO_OPTION}>
        <input
          type="checkbox"
          checked={form.companions[index]!.no_email}
          onChange={(event) =>
            change((current) => setNoEmail(current, index, event.target.checked))
          }
          aria-describedby={hintId}
          className={GOLD_CHECKBOX}
        />
        {copy('travellers.noEmail')}
      </label>
      <p id={hintId} className={FIELD_HINT}>
        {copy('travellers.noEmailHint')}
      </p>
    </div>
  );
}

/** Card #772: required for an adult unless they have none; a child may leave it out. */
export default function TravellerEmailField({ index }: { index: number }) {
  const { form } = usePackageForm();
  const copy = useHajjPackageCopy();
  const traveller = form.companions[index]!;
  const isAdult = traveller.person_type === 'adult';
  return (
    <PackageInput
      path={`companions.${index}.email`}
      label={copy(isAdult ? 'fields.travellerEmail' : 'fields.email')}
      type="email"
      autoComplete="off"
      dir="ltr"
      disabled={isAdult && traveller.no_email}
      hint={isAdult ? undefined : copy('travellers.childEmailHint')}
      below={isAdult ? <NoEmailChoice index={index} /> : undefined}
    />
  );
}
