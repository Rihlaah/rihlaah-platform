'use client';

import { setRoomPerPerson } from '@/lib/services/hajj-package/page/package-form';
import { personName } from '@/lib/services/hajj-package/page/package-missing';
import { GOLD_CHECKBOX, PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { FIELD_HINT, RADIO_OPTION } from '@/lib/utils/hajj-registration-ui';
import ChoiceField from '@/components/hajj/registration/ChoiceField';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import { PackageSelect } from '../package/PackageFields';
import { roomTypeOption } from '../package/PersonFields';

type Options = { value: string; label: string }[];

function CommonRoom({ options }: { options: Options }) {
  const { form, errors, set } = usePackageForm();
  const copy = useHajjPackageCopy();
  return (
    <div>
      <ChoiceField
        path="room_type"
        legend={copy('rooms.common')}
        value={form.room_type}
        options={options}
        onChange={(value) => set('room_type', value)}
        error={errors.room_type}
      />
      <p className={FIELD_HINT}>{copy('celebrity.rooms.hint')}</p>
    </div>
  );
}

function RoomPerPerson({ options }: { options: Options }) {
  const { view, form } = usePackageForm();
  const copy = useHajjPackageCopy();
  const main = view.persons.find((person) => person.is_main_applicant);
  const applicant = personName(main ?? view.registration.contact, copy('summary.you'));
  const people = [
    { path: 'main_applicant.room_type', name: applicant },
    ...form.companions.map((traveller, index) => ({
      path: `companions.${index}.room_type`,
      name: personName(traveller, copy('travellers.name', { number: index + 1 })),
    })),
  ];
  return (
    <>
      {people.map((person) => (
        <PackageSelect
          key={person.path}
          path={person.path}
          label={person.name}
          placeholder={copy('celebrity.rooms.choose')}
          options={options}
        />
      ))}
    </>
  );
}

/** One room type for everyone, or one per person; nothing when the package offers no choice. */
export default function CelebrityRooms() {
  const { view, form, change } = usePackageForm();
  const copy = useHajjPackageCopy();
  const chosen = view.packages.find((option) => option.id === view.registration.package_id);
  if (!chosen?.room_types.length) {
    return null;
  }
  const options = chosen.room_types.map((roomType) =>
    roomTypeOption(roomType, (count) => copy('rooms.type', { count })),
  );
  return (
    <div className={`${PANEL_CARD} flex flex-col gap-4`}>
      {!form.room_per_person && <CommonRoom options={options} />}
      <label className={RADIO_OPTION}>
        <input
          type="checkbox"
          checked={form.room_per_person}
          onChange={(event) => change((current) => setRoomPerPerson(current, event.target.checked))}
          className={GOLD_CHECKBOX}
        />
        {copy('rooms.perPerson')}
      </label>
      {form.room_per_person && <RoomPerPerson options={options} />}
    </div>
  );
}
