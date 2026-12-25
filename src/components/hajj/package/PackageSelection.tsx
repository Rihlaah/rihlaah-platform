'use client';

import { choosePackage, setRoomPerPerson } from '@/lib/services/hajj-package/page/package-form';
import {
  GOLD_CHECKBOX,
  GOLD_RADIO,
  PANEL_CARD,
  ROW_CARD_CHECKABLE,
  ROW_TEXT,
  ROW_TITLE,
} from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_SECTION } from '@/lib/utils/hajj-landing-styles';
import {
  FIELD_ERROR,
  hajjErrorId,
  hajjFieldId,
  RADIO_OPTION,
} from '@/lib/utils/hajj-registration-ui';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';
import { usePackageForm } from '@/hooks/useHajjPackageForm';

import { PackageSelect } from './PackageFields';
import { roomTypeOption } from './PersonFields';

import type { HajjPackageOption } from '@/lib/services/hajj-package/package-types';

function PackageRadio({ option, index }: { option: HajjPackageOption; index: number }) {
  const { form, change } = usePackageForm();
  const copy = useHajjPackageCopy();
  const id = hajjFieldId('package_id');
  return (
    <label className={ROW_CARD_CHECKABLE}>
      <input
        id={index === 0 ? id : `${id}-${option.id}`}
        type="radio"
        name="package_id"
        checked={form.package_id === option.id}
        onChange={() => change((current) => choosePackage(current, option.id, option.room_types))}
        className={GOLD_RADIO}
      />
      <span className="min-w-0 flex-1">
        <span className={ROW_TITLE}>{option.name}</span>
        {option.nusuk_package_name && (
          <span className={ROW_TEXT}>
            {copy('selection.nusukName', { name: option.nusuk_package_name })}
          </span>
        )}
      </span>
    </label>
  );
}

function PackageRadios() {
  const { view, errors } = usePackageForm();
  const copy = useHajjPackageCopy();
  if (!view.packages.length) {
    return <p>{copy('selection.empty', { organization: view.organization.name })}</p>;
  }
  return (
    <fieldset
      className="flex flex-col gap-3"
      aria-describedby={errors.package_id ? hajjErrorId('package_id') : undefined}
    >
      <legend className="mb-2">{copy('selection.legend')}</legend>
      {view.packages.map((option, index) => (
        <PackageRadio key={option.id} option={option} index={index} />
      ))}
      {errors.package_id && (
        <p id={hajjErrorId('package_id')} className={FIELD_ERROR}>
          {errors.package_id}
        </p>
      )}
    </fieldset>
  );
}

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

/** The bought package and the room types of it. */
export default function PackageSelection() {
  const { view, form } = usePackageForm();
  const copy = useHajjPackageCopy();
  const chosen = view.packages.find((option) => option.id === form.package_id);
  return (
    <section className={`${PANEL_CARD} flex flex-col gap-4`} aria-labelledby="hajj-package-pick">
      <h2 id="hajj-package-pick" className={CARD_TITLE_SECTION}>
        {copy('selection.title')}
      </h2>
      <PackageRadios />
      {chosen && chosen.room_types.length > 0 && <RoomTypes roomTypes={chosen.room_types} />}
    </section>
  );
}
