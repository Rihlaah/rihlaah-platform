'use client';

import { type FormEvent } from 'react';

import { CH_ACTIONS, CH_SECTION_TITLE } from '@/lib/utils/celebrity-package-styles';
import { PANEL_CARD, PRIMARY_BUTTON, SECONDARY_BUTTON } from '@/lib/utils/hajj-guide-styles';
import { FAILURE_BOX } from '@/lib/utils/hajj-package-styles';
import {
  FIELD_CONTROL,
  FIELD_ERROR,
  FIELD_INPUT,
  FIELD_LABEL,
  FIELD_ROW,
  hajjErrorId,
  hajjFieldId,
} from '@/lib/utils/hajj-registration-ui';
import ErrorSummary from '@/components/hajj/registration/ErrorSummary';
import { useHajjPackageCopy } from '@/hooks/useHajjPackageCopy';

import { type PackageReportFormProps, useReport } from '../package/PackageReportForm';
import CelebrityChoiceCard from './CelebrityChoiceCard';

import type { HajjPackageOption } from '@/lib/services/hajj-package/package-types';

type Report = ReturnType<typeof useReport>;

/** "3- of 4-persoonskamer" from the room types "3-persoons" and "4-persoons". */
function useRoomTypesText() {
  const copy = useHajjPackageCopy();
  return (roomTypes: string[]) => {
    const sizes = roomTypes.map((roomType) => Number.parseInt(roomType, 10));
    const last = sizes.pop();
    if (last === undefined) {
      return '';
    }
    const count = sizes.length ? `${sizes.map((size) => `${size}-`).join(', ')} ` : '';
    return sizes.length
      ? copy('celebrity.selection.roomsMany', { others: count.trim(), last })
      : copy('celebrity.selection.roomsOne', { last });
  };
}

function Packages({ packages, report }: { packages: HajjPackageOption[]; report: Report }) {
  const copy = useHajjPackageCopy();
  const roomTypesText = useRoomTypesText();
  const error = report.errors.package_id;
  const hintsOf = (option: HajjPackageOption) =>
    [
      option.nusuk_package_name
        ? copy('selection.nusukName', { name: option.nusuk_package_name })
        : '',
      roomTypesText(option.room_types),
    ].filter(Boolean);
  return (
    <div
      id={hajjFieldId('package_id')}
      tabIndex={-1}
      role="group"
      aria-label={copy('selection.legend')}
      aria-describedby={error ? hajjErrorId('package_id') : undefined}
      className="grid gap-4"
    >
      {packages.map((option) => (
        <CelebrityChoiceCard
          key={option.id}
          label={option.name}
          hints={hintsOf(option)}
          isPressed={report.packageId === option.id}
          onPress={() => report.setPackageId(option.id)}
        />
      ))}
      {error && (
        <p id={hajjErrorId('package_id')} className={FIELD_ERROR}>
          {error}
        </p>
      )}
    </div>
  );
}

function PersonCount({ maximum, report }: { maximum: number; report: Report }) {
  const copy = useHajjPackageCopy();
  const error = report.errors.person_count;
  const id = hajjFieldId('person_count');
  return (
    <div className={`${PANEL_CARD} ${FIELD_ROW}`}>
      <label htmlFor={id} className={FIELD_LABEL}>
        {copy('selection.persons')}
      </label>
      <div className={FIELD_CONTROL}>
        <select
          id={id}
          className={FIELD_INPUT}
          value={report.persons}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? hajjErrorId('person_count') : undefined}
          onChange={(event) => report.setPersons(event.target.value)}
        >
          <option value="">{copy('celebrity.selection.choose')}</option>
          {Array.from({ length: maximum }, (_, index) => (
            <option key={index} value={index + 1}>
              {index + 1}
            </option>
          ))}
        </select>
        {error && (
          <p id={hajjErrorId('person_count')} className={FIELD_ERROR}>
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

function Actions({ report, onCancel }: { report: Report; onCancel: () => void }) {
  const copy = useHajjPackageCopy();
  return (
    <>
      <ErrorSummary errors={report.errors} attempt={report.attempt} />
      {report.failure && (
        <p role="alert" className={FAILURE_BOX}>
          {report.failure}
        </p>
      )}
      <div className={CH_ACTIONS}>
        <button type="submit" className={PRIMARY_BUTTON} disabled={report.isBusy}>
          {copy(report.isBusy ? 'saving' : 'selection.report')}
        </button>
        <button type="button" className={SECONDARY_BUTTON} onClick={onCancel}>
          {copy('cancel')}
        </button>
      </div>
    </>
  );
}

/** Step 1 answered with yes: the package and the number of persons, sent on their own. */
export default function CelebrityReportForm(props: PackageReportFormProps) {
  const copy = useHajjPackageCopy();
  const report = useReport(props);
  const packages = props.view.packages
    .filter((option) => option.is_active)
    .sort((first, second) => first.sort_order - second.sort_order);
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void report.send();
  };
  if (!packages.length) {
    return <p className={PANEL_CARD}>{copy('selection.empty')}</p>;
  }
  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className="flex flex-col gap-4"
      aria-labelledby="hajj-package-pick"
    >
      <div>
        <h2 id="hajj-package-pick" className={CH_SECTION_TITLE}>
          {copy('selection.title')}
        </h2>
        <p className="mt-2">{copy('celebrity.selection.intro')}</p>
      </div>
      <Packages packages={packages} report={report} />
      <PersonCount maximum={props.view.registration.max_persons} report={report} />
      <Actions report={report} onCancel={props.onCancel} />
    </form>
  );
}
