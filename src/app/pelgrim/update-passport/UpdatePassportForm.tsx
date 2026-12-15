'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { APP_LOCALE_HEADER } from '@/lib/i18n/locale-cookie';
import { DEFAULT_ORGANIZATION_TIME_ZONE, formatDateLong } from '@/lib/utils/date-time';
import { useAppLocale } from '@/hooks/useAppLocale';

import type {
  PassportField,
  PassportFormValues,
} from '@/app/booking/complete-profile/PassportSection';
import type { Settings } from '@/app/booking/complete-profile/ProfileFormFields';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { FormEvent } from 'react';

import PassportSection from '@/app/booking/complete-profile/PassportSection';

export interface FailingTrip {
  trip_id: string;
  trip_name: string;
  end_date: string;
  required_until: string;
}

interface SubmitFailure {
  code: string;
  failingTrips: FailingTrip[];
  newLinkSent: boolean;
}

interface SubmitState {
  isSubmitting: boolean;
  isDone: boolean;
  /** Key under `public.passportUpdate`; the text follows the language of the page. */
  errorKey: string | null;
  failure: SubmitFailure | null;
}

interface UpdatePassportFormProps {
  token: string;
  pilgrimName: string;
  settings: Settings;
}

const SUBMIT_ENDPOINT = '/api/public/passport-update';
const INSUFFICIENT_CODE = 'PASSPORT_STILL_INSUFFICIENT';

const EMPTY_VALUES: PassportFormValues = {
  passportNumber: '',
  passportExpiry: '',
  passportFile: null,
  passportDocumentUrl: null,
  passportUploading: false,
};

const IDLE_STATE: SubmitState = {
  isSubmitting: false,
  isDone: false,
  errorKey: null,
  failure: null,
};

const GENERIC_ERROR_KEY = 'genericError';
const MISSING_FIELDS_ERROR_KEY = 'missingFields';

// The server answers a code; the page shows the sentence of that code.
const TOKEN_MESSAGE_KEYS: Record<string, string> = {
  TOKEN_NOT_FOUND: 'invalidLink.message',
  TOKEN_REVOKED: 'revoked.message',
  TOKEN_ALREADY_USED: 'used.message',
  TOKEN_EXPIRED: 'expired.message',
};

// --- Submission ---

function isComplete(values: PassportFormValues): boolean {
  return Boolean(values.passportNumber.trim() && values.passportExpiry && values.passportFile);
}

function buildFormData(token: string, values: PassportFormValues): FormData {
  const formData = new FormData();
  formData.append('token', token);
  formData.append('passport_number', values.passportNumber.trim());
  formData.append('passport_expiry_date', values.passportExpiry);
  if (values.passportFile) {
    formData.append('file', values.passportFile);
  }
  return formData;
}

async function readFailure(response: Response): Promise<SubmitFailure> {
  try {
    const body = (await response.json()) as {
      error?: string;
      failingTrips?: FailingTrip[];
      newLinkSent?: boolean;
    };
    return {
      code: body.error ?? 'UNKNOWN',
      failingTrips: body.failingTrips ?? [],
      newLinkSent: body.newLinkSent ?? false,
    };
  } catch {
    return { code: 'UNKNOWN', failingTrips: [], newLinkSent: false };
  }
}

function toFailureState(failure: SubmitFailure): SubmitState {
  if (failure.code === INSUFFICIENT_CODE) {
    return { ...IDLE_STATE, failure };
  }
  return { ...IDLE_STATE, errorKey: TOKEN_MESSAGE_KEYS[failure.code] ?? GENERIC_ERROR_KEY };
}

async function postPassportUpdate(
  token: string,
  values: PassportFormValues,
  locale: EnabledLocale,
): Promise<SubmitState> {
  try {
    // The answer of the server is in the language of this page.
    const response = await fetch(SUBMIT_ENDPOINT, {
      method: 'POST',
      headers: { [APP_LOCALE_HEADER]: locale },
      body: buildFormData(token, values),
    });
    if (response.ok) {
      return { ...IDLE_STATE, isDone: true };
    }
    return toFailureState(await readFailure(response));
  } catch {
    return { ...IDLE_STATE, errorKey: GENERIC_ERROR_KEY };
  }
}

function usePassportUpdate(token: string) {
  const locale = useAppLocale();
  const [values, setValues] = useState<PassportFormValues>(EMPTY_VALUES);
  const [state, setState] = useState<SubmitState>(IDLE_STATE);

  function handleChange(field: PassportField, value: PassportFormValues[PassportField]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isComplete(values)) {
      setState({ ...IDLE_STATE, errorKey: MISSING_FIELDS_ERROR_KEY });
      return;
    }
    setState({ ...IDLE_STATE, isSubmitting: true });
    setState(await postPassportUpdate(token, values, locale));
  }

  return { values, state, handleChange, handleSubmit };
}

// --- Presentation ---

function SuccessNotice() {
  const translate = useTranslations('public.passportUpdate');
  return (
    <p className="rounded-lg border border-green-200 bg-green-50 p-4 text-base text-green-800">
      {translate('success')}
    </p>
  );
}

function ErrorNotice({ message }: { message: string }) {
  return (
    <p className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      {message}
    </p>
  );
}

function InsufficientNotice({ failure }: { failure: SubmitFailure }) {
  const translate = useTranslations('public.passportUpdate.insufficient');
  const locale = useAppLocale();
  return (
    <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <p className="font-semibold">{translate('heading')}</p>
      <ul className="mt-2 space-y-1">
        {failure.failingTrips.map((trip) => (
          <li key={trip.trip_id}>
            {translate('trip', {
              trip: isolateLeftToRight(trip.trip_name, locale),
              date: isolateLeftToRight(
                formatDateLong(trip.required_until, DEFAULT_ORGANIZATION_TIME_ZONE, locale),
                locale,
              ),
            })}
          </li>
        ))}
      </ul>
      <p className="mt-3">
        {failure.newLinkSent ? translate('newLinkSent') : translate('noNewLink')}
      </p>
    </div>
  );
}

function SubmitButton({ isSubmitting, isDisabled, buttonColor }: SubmitButtonProps) {
  const translate = useTranslations('public.passportUpdate');
  const translateStatus = useTranslations('common.status');
  return (
    <button
      type="submit"
      disabled={isDisabled}
      className={`mt-8 w-full rounded-lg px-6 py-3 text-base font-bold text-white transition-colors lg:rounded-xl lg:text-lg ${
        isDisabled ? 'cursor-not-allowed opacity-50' : 'hover:brightness-95'
      }`}
      style={{ backgroundColor: buttonColor }}
    >
      {isSubmitting ? translateStatus('busy') : translate('submit')}
    </button>
  );
}

interface SubmitButtonProps {
  isSubmitting: boolean;
  isDisabled: boolean;
  buttonColor: string;
}

interface PassportUpdateFieldsProps {
  values: PassportFormValues;
  state: SubmitState;
  settings: Settings;
  isLocked: boolean;
  onChange: (field: PassportField, value: PassportFormValues[PassportField]) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

function PassportUpdateFields(props: PassportUpdateFieldsProps) {
  const { values, state, settings, isLocked, onChange, onSubmit } = props;
  const translate = useTranslations('public.passportUpdate');
  return (
    <form onSubmit={onSubmit} noValidate>
      <fieldset disabled={isLocked} className="border-0 p-0">
        <PassportSection
          pilgrimId="update"
          values={values}
          settings={settings}
          onChange={onChange}
        />
      </fieldset>
      {state.errorKey && <ErrorNotice message={translate(state.errorKey)} />}
      {state.failure && <InsufficientNotice failure={state.failure} />}
      <SubmitButton
        isSubmitting={state.isSubmitting}
        isDisabled={isLocked || state.isSubmitting}
        buttonColor={settings.buttonColor}
      />
    </form>
  );
}

export default function UpdatePassportForm({
  token,
  pilgrimName,
  settings,
}: UpdatePassportFormProps) {
  const translate = useTranslations('public.passportUpdate');
  const locale = useAppLocale();
  const { values, state, handleChange, handleSubmit } = usePassportUpdate(token);
  // Issuing the replacement link revoked this page's token, whether or not
  // the email went out, so a retry here could only answer TOKEN_REVOKED.
  const isLocked = state.failure?.code === 'PASSPORT_STILL_INSUFFICIENT';

  return (
    // Card #667: passport data and the uploaded copy stay out of a replay.
    <div className="ph-no-capture px-6 py-8 md:px-8">
      <h1 className="mb-2 text-2xl font-bold text-gray-900 md:text-3xl">{translate('title')}</h1>
      <p className="mb-8 text-base text-gray-600">
        {translate('intro', { name: isolateLeftToRight(pilgrimName, locale) })}
      </p>
      {state.isDone ? (
        <SuccessNotice />
      ) : (
        <PassportUpdateFields
          values={values}
          state={state}
          settings={settings}
          isLocked={isLocked}
          onChange={handleChange}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  );
}
