'use client';

import { type FormEvent, useState } from 'react';

import {
  packageFieldMessages,
  packageReportSchema,
} from '@/lib/services/hajj-package/package-body';
import {
  type PackageFailure,
  reportPackageBought,
} from '@/lib/services/hajj-package/page/package-api-client';
import {
  GOLD_RADIO,
  PANEL_CARD,
  PRIMARY_BUTTON,
  ROW_CARD_CHECKABLE,
  ROW_TEXT,
  ROW_TITLE,
  SECONDARY_BUTTON,
} from '@/lib/utils/hajj-guide-styles';
import { CARD_TITLE_SECTION } from '@/lib/utils/hajj-landing-styles';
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
import { useHajjPackageCopy, useHajjPackageSentence } from '@/hooks/useHajjPackageCopy';

import type {
  HajjPackageOpenView,
  HajjPackageOption,
  HajjPackageView,
} from '@/lib/services/hajj-package/package-types';

// Card #830: step 1 answered with yes. Two questions, saved on their own.

export interface PackageReportFormProps {
  view: HajjPackageOpenView;
  orgSlug: string;
  token: string;
  onReported: (view: HajjPackageView) => void;
  onRefused: (failure: PackageFailure) => boolean;
  onCancel: () => void;
}

const SCHEMA_PREFIX = 'package.';

function useReport({ orgSlug, token, onReported, onRefused }: PackageReportFormProps) {
  const copy = useHajjPackageCopy();
  const sentence = useHajjPackageSentence();
  const [packageId, setPackageId] = useState('');
  const [persons, setPersons] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const show = (fields: Record<string, string>, message: string | null) => {
    setErrors(fields);
    setFailure(message);
    setAttempt((current) => current + 1);
  };
  const send = async () => {
    const report = { token, package_id: packageId, person_count: Number(persons) };
    const schema = packageReportSchema((key) => copy(key.slice(SCHEMA_PREFIX.length)));
    const checked = schema.safeParse(report);
    show(checked.success ? {} : packageFieldMessages(checked.error), null);
    if (!checked.success) {
      return;
    }
    setIsBusy(true);
    const reply = await reportPackageBought(orgSlug, report);
    setIsBusy(false);
    if (reply.ok) {
      onReported(reply.data);
    } else if (!onRefused(reply)) {
      const fields = Object.entries(reply.fields ?? {}).map(([path, text]) => [
        path,
        sentence(text),
      ]);
      const message = reply.fields ? null : sentence(reply.message) || copy('saveFailed');
      show(Object.fromEntries(fields), message);
    }
  };
  return { packageId, setPackageId, persons, setPersons, errors, failure, attempt, isBusy, send };
}

type Report = ReturnType<typeof useReport>;

interface PackageRadioProps {
  option: HajjPackageOption;
  id: string;
  report: Report;
}

function PackageRadio({ option, id, report }: PackageRadioProps) {
  const copy = useHajjPackageCopy();
  return (
    <label className={ROW_CARD_CHECKABLE}>
      <input
        id={id}
        type="radio"
        name="package_id"
        checked={report.packageId === option.id}
        onChange={() => report.setPackageId(option.id)}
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

function PackageRadios({ packages, report }: { packages: HajjPackageOption[]; report: Report }) {
  const copy = useHajjPackageCopy();
  const error = report.errors.package_id;
  const id = hajjFieldId('package_id');
  return (
    <fieldset
      className="flex flex-col gap-3"
      aria-describedby={error ? hajjErrorId('package_id') : undefined}
    >
      <legend className="mb-2">{copy('selection.legend')}</legend>
      {packages.map((option, index) => (
        <PackageRadio
          key={option.id}
          option={option}
          id={index === 0 ? id : `${id}-${option.id}`}
          report={report}
        />
      ))}
      {error && (
        <p id={hajjErrorId('package_id')} className={FIELD_ERROR}>
          {error}
        </p>
      )}
    </fieldset>
  );
}

function PersonCount({ maximum, report }: { maximum: number; report: Report }) {
  const copy = useHajjPackageCopy();
  const error = report.errors.person_count;
  const id = hajjFieldId('person_count');
  return (
    <div className={FIELD_ROW}>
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
          <option value="">{copy('fields.choose')}</option>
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

function ReportActions({ report, onCancel }: { report: Report; onCancel: () => void }) {
  const copy = useHajjPackageCopy();
  return (
    <>
      <ErrorSummary errors={report.errors} attempt={report.attempt} />
      {report.failure && (
        <p role="alert" className="rounded-[14px] border border-red-300 bg-red-50 p-4 text-red-900">
          {report.failure}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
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

export default function PackageReportForm(props: PackageReportFormProps) {
  const copy = useHajjPackageCopy();
  const report = useReport(props);
  const { view } = props;
  const packages = view.packages.filter((option) => option.is_active);
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void report.send();
  };
  if (!packages.length) {
    return (
      <p className={PANEL_CARD}>
        {copy('selection.empty', { organization: view.organization.name })}
      </p>
    );
  }
  return (
    <form
      noValidate
      onSubmit={onSubmit}
      className={`${PANEL_CARD} flex flex-col gap-4`}
      aria-labelledby="hajj-package-pick"
    >
      <h2 id="hajj-package-pick" className={CARD_TITLE_SECTION}>
        {copy('selection.title')}
      </h2>
      <PackageRadios packages={packages} report={report} />
      <PersonCount maximum={view.registration.max_persons} report={report} />
      <ReportActions report={report} onCancel={props.onCancel} />
    </form>
  );
}
