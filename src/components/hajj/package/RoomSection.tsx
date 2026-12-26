'use client';

import { setRoomPerPerson } from '@/lib/services/hajj-package/page/package-form';
import { GOLD_CHECKBOX, PANEL_CARD } from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_SECTION } from '@/lib/utils/hajj-landing-styles';
import { RADIO_OPTION } from '@/lib/utils/hajj-registration-ui';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import { PackageSelect } from './PackageFields';
import { roomTypeOption } from './PersonFields';

function RoomTypes({ roomTypes }: { roomTypes: string[] }) {
  const { form, change } = usePackageForm();
  const copy = useHajjPackageCopy();
  const options = roomTypes.map((roomType) =>
    roomTypeOption(roomType, (count) => copy('rooms.type', { count })),
  );
  return (
    <>
      {!form.room_per_person && (
        <PackageSelect
          path="room_type"
          label={copy('rooms.common')}
          placeholder={copy('fields.choose')}
          options={options}
        />
      )}
      <label className={RADIO_OPTION}>
        <input
          type="checkbox"
          checked={form.room_per_person}
          onChange={(event) => change((current) => setRoomPerPerson(current, event.target.checked))}
          className={GOLD_CHECKBOX}
        />
        {copy('rooms.perPerson')}
      </label>
    </>
  );
}

/** One room type for everyone, or one per person; nothing when the package offers no choice. */
export default function RoomSection() {
  const { view } = usePackageForm();
  const copy = useHajjPackageCopy();
  const chosen = view.packages.find((option) => option.id === view.registration.package_id);
  if (!chosen?.room_types.length) {
    return null;
  }
  return (
    <section className={`${PANEL_CARD} flex flex-col gap-4`} aria-labelledby="hajj-package-rooms">
      <h2 id="hajj-package-rooms" className={CARD_TITLE_SECTION}>
        {copy('rooms.title')}
      </h2>
      <RoomTypes roomTypes={chosen.room_types} />
    </section>
  );
}
