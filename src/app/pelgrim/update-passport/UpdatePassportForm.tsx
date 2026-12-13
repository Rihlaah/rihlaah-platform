'use client';

import { useState } from 'react';

import { formatDutchDate } from '@/lib/utils/passport-validity';

import type {
  PassportField,
  PassportFormValues,
} from '@/app/booking/complete-profile/PassportSection';
import type { Settings } from '@/app/booking/complete-profile/ProfileFormFields';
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
  errorMessage: string | null;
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
  errorMessage: null,
  failure: null,
};

const TOKEN_MESSAGES: Record<string, string> = {
  TOKEN_NOT_FOUND: 'Deze link is niet (meer) geldig. Neem contact op met uw reisorganisatie.',
  TOKEN_REVOKED:
    'Deze link is vervangen door een nieuwere link. Gebruik de link uit de meest recente e-mail.',
  TOKEN_ALREADY_USED: 'Uw paspoortgegevens zijn al via deze link bijgewerkt.',
  TOKEN_EXPIRED:
    'Deze link is verlopen. Neem contact op met uw reisorganisatie voor een nieuwe link.',
};

const GENERIC_ERROR = 'Er is iets misgegaan. Probeer het later opnieuw.';
const MISSING_FIELDS_ERROR =
  'Vul het paspoortnummer en de vervaldatum in en upload een kopie van uw paspoort.';
const INSUFFICIENT_HEADING = 'Dit paspoort is nog niet lang genoeg geldig:';
const NEW_LINK_SENT_MESSAGE =
  'We hebben u een e-mail met een nieuwe link gestuurd om het opnieuw te proberen.';
const NO_NEW_LINK_MESSAGE =
  'Deze link kan niet opnieuw worden gebruikt. Neem contact op met uw reisorganisatie voor een nieuwe link.';
const SUCCESS_MESSAGE = 'Bedankt! Uw paspoortgegevens zijn bijgewerkt.';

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
  return { ...IDLE_STATE, errorMessage: TOKEN_MESSAGES[failure.code] ?? GENERIC_ERROR };
}

async function postPassportUpdate(token: string, values: PassportFormValues): Promise<SubmitState> {
  try {
    const response = await fetch(SUBMIT_ENDPOINT, {
      method: 'POST',
      body: buildFormData(token, values),
    });
    if (response.ok) {
      return { ...IDLE_STATE, isDone: true };
    }
    return toFailureState(await readFailure(response));
  } catch {
    return { ...IDLE_STATE, errorMessage: GENERIC_ERROR };
  }
}

function usePassportUpdate(token: string) {
  const [values, setValues] = useState<PassportFormValues>(EMPTY_VALUES);
  const [state, setState] = useState<SubmitState>(IDLE_STATE);

  function handleChange(field: PassportField, value: PassportFormValues[PassportField]) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isComplete(values)) {
      setState({ ...IDLE_STATE, errorMessage: MISSING_FIELDS_ERROR });
      return;
    }
    setState({ ...IDLE_STATE, isSubmitting: true });
    setState(await postPassportUpdate(token, values));
  }

  return { values, state, handleChange, handleSubmit };
}

// --- Presentation ---

function SuccessNotice() {
  return (
    <p className="rounded-lg border border-green-200 bg-green-50 p-4 text-base text-green-800">
      {SUCCESS_MESSAGE}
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
  return (
    <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <p className="font-semibold">{INSUFFICIENT_HEADING}</p>
      <ul className="mt-2 space-y-1">
        {failure.failingTrips.map((trip) => (
          <li key={trip.trip_id}>
            {`${trip.trip_name}: geldig tot minimaal ${formatDutchDate(trip.required_until)}`}
          </li>
        ))}
      </ul>
      <p className="mt-3">{failure.newLinkSent ? NEW_LINK_SENT_MESSAGE : NO_NEW_LINK_MESSAGE}</p>
    </div>
  );
}

function SubmitButton({ isSubmitting, isDisabled, buttonColor }: SubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={isDisabled}
      className={`mt-8 w-full rounded-lg px-6 py-3 text-base font-bold text-white transition-colors lg:rounded-xl lg:text-lg ${
        isDisabled ? 'cursor-not-allowed opacity-50' : 'hover:brightness-95'
      }`}
      style={{ backgroundColor: buttonColor }}
    >
      {isSubmitting ? 'Bezig...' : 'Gegevens opslaan'}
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
      {state.errorMessage && <ErrorNotice message={state.errorMessage} />}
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
  const { values, state, handleChange, handleSubmit } = usePassportUpdate(token);
  // Issuing the replacement link revoked this page's token, whether or not
  // the email went out, so a retry here could only answer TOKEN_REVOKED.
  const isLocked = state.failure?.code === 'PASSPORT_STILL_INSUFFICIENT';

  return (
    // Card #667: passport data and the uploaded copy stay out of a replay.
    <div className="ph-no-capture px-6 py-8 md:px-8">
      <h1 className="mb-2 text-2xl font-bold text-gray-900 md:text-3xl">
        Paspoortgegevens bijwerken
      </h1>
      <p className="mb-8 text-base text-gray-600">
        {`Voor ${pilgrimName}. Vul de gegevens van het nieuwe paspoort in en upload een kopie.`}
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
