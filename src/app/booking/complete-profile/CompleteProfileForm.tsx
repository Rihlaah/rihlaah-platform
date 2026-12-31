'use client';

import { useCallback, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';

import { CheckCircle } from 'lucide-react';
import { toast } from 'sonner';

import { DEFAULT_COUNTRY_CODE } from '@/lib/constants/country-codes';
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { joinNames } from '@/lib/i18n/format';
import { APP_LOCALE_HEADER } from '@/lib/i18n/locale-cookie';
import { translatePilgrimMessage } from '@/lib/i18n/pilgrim-messages';
import {
  parseMedicalConditions,
  withoutPlaceholderName,
} from '@/lib/services/booking/completion-person-values';
import { personTypeByName, roomPlacesFor } from '@/lib/services/booking/pricing/person-type-lookup';
import { readUploadErrorMessage } from '@/lib/utils/backend-error-message';
import { validateUploadSize } from '@/lib/utils/prepare-upload-file';
import { ErrorToast } from '@/components/ui/ErrorToast';
import { SuccessToast } from '@/components/ui/SuccessToast';
import { useAppLocale } from '@/hooks/useAppLocale';

import CompleteProfilePilgrimCard from './CompleteProfilePilgrimCard';
import ExtrasAssignmentSection from './ExtrasAssignmentSection';
import PartialTokenHeading from './PartialTokenHeading';
import {
  initialSpokenLanguages,
  pilgrimsMissingSpokenLanguages,
  reportMissingSpokenLanguages,
  reportSpokenLanguageRefusal,
  spokenLanguagesPayload,
} from './spoken-languages-form';
import { useExtrasAssignment } from './useExtrasAssignment';
import VersionConflictNotice from './VersionConflictNotice';

import type { BookingPilgrim, PilgrimFormData, Settings } from './CompleteProfilePilgrimCard';
import type { ExtrasAssignmentState } from './useExtrasAssignment';
import type {
  BookedExtraAssignment,
  ExtraAssignmentPayload,
} from '@/lib/booking-extras/extras-assignment';
import type { UpgradeStay } from '@/lib/booking-extras/upgrade-stay';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type { RoomOffer } from '@/lib/services/booking/complete-profile-rooms';
import type { PersonTypeConfig } from '@/lib/types/person-type';

interface RoomSelection {
  room_type_count_id?: string;
  room_type?: string;
  room_type_label?: string;
  quantity?: number;
  [key: string]: unknown;
}

interface Booking {
  id: string;
  booking_number: string;
  total_amount: number;
  deposit_amount: number | null;
  payment_status: string;
  booking_status: string;
  organization_id: string;
  room_selection: RoomSelection[] | null;
  trip: {
    id: string;
    trip_name: string | null;
    start_date: string | null;
    end_date: string | null;
  } | null;
  booking_pilgrims: BookingPilgrim[] | null;
  /** Booking version at page load; sent back so a changed booking is detected (card #647). */
  version?: number | null;
  /** Partial link: the main booker, not shown, so "same as main booker" still copies. */
  main_booker_context?: BookingPilgrim | null;
}

interface Organization {
  id: string;
  company_name: string;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  phone: string | null;
  email: string | null;
}

interface CompleteProfileFormProps {
  booking: Booking;
  token: string;
  settings: Settings;
  organization: Organization;
  personTypes: PersonTypeConfig[];
  extras?: BookedExtraAssignment[];
  /** Card #802: the upgrade hotels of the trip, when an upgrade is booked. */
  upgradeStays?: UpgradeStay[];
  /** Card #647: the link covers only the persons in `booking.booking_pilgrims`. */
  isPartial?: boolean;
  /** Card #865: the booked rooms the persons of the link choose from. */
  roomOffer?: RoomOffer;
}

// Card #703: the texts the plain helpers of this form need, in the language of the page.
interface FormTexts {
  locale: EnabledLocale;
  /** `public.completeProfile` */
  translate: Translate;
  /** `pilgrims.messages`: the Dutch refusals of the upload helpers. */
  translateMessage: Translate;
  uploadFailed: string;
  unexpectedError: string;
}

/** The token of the link and the texts, for every call this form makes to the API. */
interface FormRequest {
  token: string;
  texts: FormTexts;
}

function useFormTexts(): FormTexts {
  const locale = useAppLocale();
  const translate = useTranslations('public.completeProfile');
  const translateMessage = useTranslations('pilgrims.messages');
  const uploadFailed = useTranslations('pilgrims.detail.errors')('uploadFailed');
  const unexpectedError = useTranslations('public.booking.mobile')('unexpectedError');
  return useMemo(
    () => ({ locale, translate, translateMessage, uploadFailed, unexpectedError }),
    [locale, translate, translateMessage, uploadFailed, unexpectedError],
  );
}

function useFormRequest(token: string): FormRequest {
  const texts = useFormTexts();
  return useMemo(() => ({ token, texts }), [token, texts]);
}

// The answer of the API is in the language of this page.
function localeHeaders(locale: EnabledLocale, extra: Record<string, string> = {}) {
  return { ...extra, [APP_LOCALE_HEADER]: locale };
}

/** A person type with `room_places === 0` (e.g. a baby) shares the main
 * booker's room instead of picking one, and defaults to "same as main
 * booker" for its contact/address/emergency-contact fields (§11 Q3). */
function isRoomlessPilgrim(pilgrim: BookingPilgrim, personTypes: PersonTypeConfig[]): boolean {
  return roomPlacesFor(personTypes, pilgrim.person_type_label ?? '') === 0;
}

function personTypeSortOrder(personTypes: PersonTypeConfig[], label: string | null): number {
  return personTypeByName(personTypes, label ?? '')?.sortOrder ?? Number.POSITIVE_INFINITY;
}

function comparePilgrims(personTypes: PersonTypeConfig[]) {
  return (pilgrimA: BookingPilgrim, pilgrimB: BookingPilgrim): number => {
    if (pilgrimA.type === 'main') {
      return -1;
    }
    if (pilgrimB.type === 'main') {
      return 1;
    }
    return (
      personTypeSortOrder(personTypes, pilgrimA.person_type_label) -
      personTypeSortOrder(personTypes, pilgrimB.person_type_label)
    );
  };
}

function sortPilgrims(
  pilgrims: BookingPilgrim[],
  personTypes: PersonTypeConfig[],
): BookingPilgrim[] {
  return [...pilgrims].sort(comparePilgrims(personTypes));
}

function formatDateForInput(dateString: string | null): string {
  if (!dateString) {
    return '';
  }
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      return '';
    }
    return date.toISOString().split('T')[0];
  } catch {
    return '';
  }
}

function initializePilgrimPersonalData(pilgrim: BookingPilgrim) {
  return {
    gender: (pilgrim.gender as 'male' | 'female') || '',
    firstName: withoutPlaceholderName(pilgrim.first_name),
    lastName: withoutPlaceholderName(pilgrim.last_name),
    birthdate: pilgrim.birthdate || '',
    nationality: pilgrim.nationality || '',
    email: pilgrim.email || '',
    phone: pilgrim.phone || '',
    countryCode: pilgrim.country_code || DEFAULT_COUNTRY_CODE,
    address: pilgrim.address || '',
    postalCode: pilgrim.postal_code || '',
    city: pilgrim.city || '',
  };
}

function initializePilgrimDocumentData(pilgrim: BookingPilgrim) {
  return {
    passportNumber: pilgrim.passport_number || '',
    passportExpiry: formatDateForInput(pilgrim.passport_expiry_date),
    passportFile: null as File | null,
    passportDocumentUrl: pilgrim.passport_document_url || null,
    passportUploading: false,
    passportPhotoFile: null as File | null,
    passportPhotoUrl: pilgrim.passport_photo_url || null,
    passportPhotoUploading: false,
    passportPhotoMissing: false,
    diet: '',
    medicalCondition: parseMedicalConditions(pilgrim.medical_conditions),
    wheelchair: pilgrim.wheelchair ?? false,
    assignedRoom: pilgrim.preferred_roomtype || '',
    emergencyContactName: pilgrim.emergency_contact_name || '',
    emergencyContactPhone: pilgrim.emergency_contact_mobile || '',
    emergencyContactRelation: pilgrim.emergency_contact_relationship || '',
  };
}

function initializePilgrimFormData(
  pilgrim: BookingPilgrim,
  personTypes: PersonTypeConfig[],
): PilgrimFormData {
  const isRoomless = isRoomlessPilgrim(pilgrim, personTypes);
  return {
    ...initializePilgrimPersonalData(pilgrim),
    ...initializePilgrimDocumentData(pilgrim),
    spokenLanguages: initialSpokenLanguages(pilgrim),
    // Roomless dependents (e.g. babies) never have their own email/login, so
    // default them to the main booker's account and hide the contact section
    // automatically. Remains editable per traveler (§11 Q3).
    useMainBookerData: isRoomless,
    useMainBookerAddress: isRoomless,
    useMainBookerEmergencyContact: isRoomless,
  };
}

function buildInitialFormData(
  pilgrims: BookingPilgrim[],
  personTypes: PersonTypeConfig[],
): Record<string, PilgrimFormData> {
  const initialData: Record<string, PilgrimFormData> = {};
  pilgrims.forEach((pilgrim) => {
    initialData[pilgrim.id] = initializePilgrimFormData(pilgrim, personTypes);
  });
  return initialData;
}

function calculateRoomInventory(roomSelection: RoomSelection[] | null): Record<string, number> {
  if (!roomSelection || !Array.isArray(roomSelection)) {
    return {};
  }
  const inventory: Record<string, number> = {};
  roomSelection.forEach((room) => {
    const roomType = room.room_type_label || room.room_type || 'Kamer';
    const quantity = room.quantity || 1;
    inventory[roomType] = (inventory[roomType] || 0) + quantity;
  });
  return inventory;
}

function cleanString(value: string): string | null {
  return value.trim() === '' ? null : value;
}

function cleanArray(value: string[]): string[] | null {
  return value.length === 0 ? null : value;
}

function copyMainBookerAddress(
  pilgrim: PilgrimFormData,
  mainBookerData: PilgrimFormData,
): PilgrimFormData {
  return {
    ...pilgrim,
    address: mainBookerData.address,
    postalCode: mainBookerData.postalCode,
    city: mainBookerData.city,
  };
}

function copyMainBookerEmergencyContact(
  pilgrim: PilgrimFormData,
  mainBookerData: PilgrimFormData,
): PilgrimFormData {
  return {
    ...pilgrim,
    emergencyContactName: mainBookerData.emergencyContactName,
    emergencyContactPhone: mainBookerData.emergencyContactPhone,
    emergencyContactRelation: mainBookerData.emergencyContactRelation,
  };
}

function copyMainBookerContact(
  pilgrim: PilgrimFormData,
  mainBookerData: PilgrimFormData,
): PilgrimFormData {
  // Copy phone / country code only. The email is deliberately NOT copied:
  // sharing the main booker's email makes the RPC dedupe the dependent onto
  // the main booker's pilgrims row and overwrite it. The dependent stays
  // email-less and inherits the main booker's auth account server-side.
  return {
    ...pilgrim,
    phone: mainBookerData.phone,
    countryCode: mainBookerData.countryCode,
  };
}

function applyMainBookerDataToSubmission(
  submissionData: Record<string, PilgrimFormData>,
  mainBookerData: PilgrimFormData,
  mainBookerId: string,
): Record<string, PilgrimFormData> {
  const next: Record<string, PilgrimFormData> = { ...submissionData };
  for (const pilgrimId of Object.keys(next)) {
    if (pilgrimId === mainBookerId) {
      continue;
    }
    let updated = next[pilgrimId];
    if (updated.useMainBookerAddress) {
      updated = copyMainBookerAddress(updated, mainBookerData);
    }
    if (updated.useMainBookerEmergencyContact) {
      updated = copyMainBookerEmergencyContact(updated, mainBookerData);
    }
    if (updated.useMainBookerData) {
      updated = copyMainBookerContact(updated, mainBookerData);
    }
    next[pilgrimId] = updated;
  }
  return next;
}

function cleanPilgrimForSubmit(bookingPilgrim: BookingPilgrim, pilgrimFormData: PilgrimFormData) {
  const useMainBookerData = pilgrimFormData.useMainBookerData ?? false;
  return {
    booking_pilgrim_id: bookingPilgrim.id,
    first_name: cleanString(pilgrimFormData.firstName),
    last_name: cleanString(pilgrimFormData.lastName),
    birthdate: cleanString(pilgrimFormData.birthdate),
    gender: cleanString(pilgrimFormData.gender),
    nationality: cleanString(pilgrimFormData.nationality),
    // Dependents reuse the main booker's account; they must never carry an
    // email or the RPC dedupes them onto the main booker's pilgrims row.
    email: useMainBookerData ? null : cleanString(pilgrimFormData.email),
    phone: cleanString(pilgrimFormData.phone),
    country_code: pilgrimFormData.countryCode || DEFAULT_COUNTRY_CODE,
    address: cleanString(pilgrimFormData.address),
    postal_code: cleanString(pilgrimFormData.postalCode),
    city: cleanString(pilgrimFormData.city),
    passport_number: cleanString(pilgrimFormData.passportNumber),
    passport_expiry_date: cleanString(pilgrimFormData.passportExpiry),
    medical_conditions: cleanArray(pilgrimFormData.medicalCondition),
    wheelchair_usage: pilgrimFormData.wheelchair,
    preferred_roomtype: cleanString(pilgrimFormData.assignedRoom),
    auth_user_id: null,
    emergency_contact_name: cleanString(pilgrimFormData.emergencyContactName),
    emergency_contact_mobile: cleanString(pilgrimFormData.emergencyContactPhone),
    emergency_contact_relationship: cleanString(pilgrimFormData.emergencyContactRelation),
    preferred_contact_method: null,
    use_main_booker_data: useMainBookerData,
    ...spokenLanguagesPayload(bookingPilgrim, pilgrimFormData),
  };
}

function buildCleanedPilgrimsForSubmit(
  bookingPilgrims: BookingPilgrim[],
  submissionData: Record<string, PilgrimFormData>,
) {
  return bookingPilgrims.map((bookingPilgrim) => {
    const pilgrimFormData = submissionData[bookingPilgrim.id];
    if (!pilgrimFormData) {
      throw new Error(`Form data not found for pilgrim ${bookingPilgrim.id}`);
    }
    return cleanPilgrimForSubmit(bookingPilgrim, pilgrimFormData);
  });
}

function cleanPilgrimForDraft(bookingPilgrim: BookingPilgrim, pilgrimFormData: PilgrimFormData) {
  return {
    booking_pilgrim_id: bookingPilgrim.id,
    first_name: cleanString(pilgrimFormData.firstName),
    last_name: cleanString(pilgrimFormData.lastName),
    birthdate: cleanString(pilgrimFormData.birthdate),
    gender: cleanString(pilgrimFormData.gender),
    email: cleanString(pilgrimFormData.email),
    phone: cleanString(pilgrimFormData.phone),
    country_code: pilgrimFormData.countryCode || DEFAULT_COUNTRY_CODE,
    address: cleanString(pilgrimFormData.address),
    postal_code: cleanString(pilgrimFormData.postalCode),
    city: cleanString(pilgrimFormData.city),
    country: null,
    nationality: cleanString(pilgrimFormData.nationality),
    passport_number: cleanString(pilgrimFormData.passportNumber),
    passport_expiry_date: cleanString(pilgrimFormData.passportExpiry),
    medical_conditions: cleanArray(pilgrimFormData.medicalCondition),
    wheelchair_usage: pilgrimFormData.wheelchair,
    emergency_contact_name: cleanString(pilgrimFormData.emergencyContactName),
    emergency_contact_mobile: cleanString(pilgrimFormData.emergencyContactPhone),
    emergency_contact_relationship: cleanString(pilgrimFormData.emergencyContactRelation),
    paspoort_afbeelding_url: pilgrimFormData.passportDocumentUrl,
    ...spokenLanguagesPayload(bookingPilgrim, pilgrimFormData),
  };
}

function buildCleanedPilgrimsForDraft(
  bookingPilgrims: BookingPilgrim[],
  submissionData: Record<string, PilgrimFormData>,
) {
  return bookingPilgrims.map((bookingPilgrim) => {
    const pilgrimFormData = submissionData[bookingPilgrim.id];
    if (!pilgrimFormData) {
      return { booking_pilgrim_id: bookingPilgrim.id };
    }
    return cleanPilgrimForDraft(bookingPilgrim, pilgrimFormData);
  });
}

async function uploadSinglePassport(
  bookingPilgrim: BookingPilgrim,
  passportFile: File,
  request: FormRequest,
): Promise<{ bookingPilgrimId: string; url: string }> {
  const formDataToSend = new FormData();
  formDataToSend.append('token', request.token);
  formDataToSend.append('booking_pilgrim_id', bookingPilgrim.id);
  formDataToSend.append('file', passportFile);
  const tooLargeMessage = validateUploadSize(passportFile);
  if (tooLargeMessage) {
    throw new Error(tooLargeMessage);
  }
  const res = await fetch('/api/booking/upload-draft', {
    method: 'POST',
    headers: localeHeaders(request.texts.locale),
    body: formDataToSend,
  });
  if (!res.ok) {
    throw new Error(await readUploadErrorMessage(res, request.texts.uploadFailed));
  }
  const data = await res.json();
  return { bookingPilgrimId: bookingPilgrim.id, url: data.url };
}

async function uploadPassportFilesForPilgrims(
  bookingPilgrims: BookingPilgrim[],
  formData: Record<string, PilgrimFormData>,
  request: FormRequest,
): Promise<{ bookingPilgrimId: string; url: string }[]> {
  const uploadPromises = bookingPilgrims
    .filter((bookingPilgrim) => {
      const pilgrimFormData = formData[bookingPilgrim.id];
      return pilgrimFormData?.passportFile && !pilgrimFormData.passportDocumentUrl;
    })
    .map((bookingPilgrim) =>
      uploadSinglePassport(bookingPilgrim, formData[bookingPilgrim.id].passportFile!, request),
    );
  return Promise.all(uploadPromises);
}

function applyUploadedUrlsToFormData(
  prevFormData: Record<string, PilgrimFormData>,
  uploadResults: { bookingPilgrimId: string; url: string }[],
): Record<string, PilgrimFormData> {
  const updated = { ...prevFormData };
  uploadResults.forEach((result) => {
    updated[result.bookingPilgrimId] = {
      ...updated[result.bookingPilgrimId],
      passportDocumentUrl: result.url,
    };
  });
  return updated;
}

interface RoomAvailabilityInput {
  currentPilgrimId: string;
  roomInventory: Record<string, number>;
  formData: Record<string, PilgrimFormData>;
  bookingPilgrims: BookingPilgrim[];
  personTypes: PersonTypeConfig[];
}

function getAvailableRoomsForPilgrim({
  currentPilgrimId,
  roomInventory,
  formData,
  bookingPilgrims,
  personTypes,
}: RoomAvailabilityInput): string[] {
  if (Object.keys(roomInventory).length === 0) {
    return [];
  }

  const roomlessPilgrimIds = new Set(
    bookingPilgrims
      .filter((pilgrim) => isRoomlessPilgrim(pilgrim, personTypes))
      .map((pilgrim) => pilgrim.id),
  );

  const selectedByOthers: Record<string, number> = {};
  Object.entries(formData).forEach(([pilgrimId, data]) => {
    if (pilgrimId === currentPilgrimId || roomlessPilgrimIds.has(pilgrimId)) {
      return;
    }
    if (data.assignedRoom) {
      selectedByOthers[data.assignedRoom] = (selectedByOthers[data.assignedRoom] || 0) + 1;
    }
  });

  const currentSelection = formData[currentPilgrimId]?.assignedRoom || '';
  return Object.entries(roomInventory)
    .filter(([roomType, total]) => {
      const available = total - (selectedByOthers[roomType] || 0);
      return available > 0 || currentSelection === roomType;
    })
    .map(([roomType]) => roomType);
}

interface SuccessViewProps {
  email: string | null;
  phone: string | null;
}

function buildContactLine(
  { email, phone }: SuccessViewProps,
  translate: Translate,
  locale: EnabledLocale,
): string {
  const values = {
    email: email ? isolateLeftToRight(email, locale) : '',
    phone: phone ? isolateLeftToRight(phone, locale) : '',
  };
  if (email && phone) {
    return translate('success.viaBoth', values);
  }
  if (email) {
    return translate('success.viaEmail', values);
  }
  return phone ? translate('success.viaPhone', values) : '';
}

function SuccessView({ email, phone }: SuccessViewProps) {
  const translate = useTranslations('public.completeProfile');
  const locale = useAppLocale();
  const contactLine = buildContactLine({ email, phone }, translate, locale);
  return (
    <div className="flex min-h-[500px] flex-col justify-center p-12 text-center">
      <div className="mb-6 flex justify-center">
        <CheckCircle className="h-24 w-24 text-green-500" />
      </div>
      <h1 className="mb-4 text-3xl font-bold text-gray-900">{translate('success.title')}</h1>
      <p className="text-lg leading-relaxed text-gray-600">{translate('success.thanks')}</p>
      <p className="mt-4 text-lg leading-relaxed text-gray-600">
        {contactLine
          ? translate('success.questionsWithContact', { contact: contactLine })
          : translate('success.questionsNoContact')}
      </p>
    </div>
  );
}

interface WelcomeCardProps {
  customerName: string;
  tripName: string;
}

function WelcomeCard({ customerName, tripName }: WelcomeCardProps) {
  const translate = useTranslations('public.completeProfile.welcome');
  const locale = useAppLocale();
  return (
    <div className="mb-8 rounded-[32px] bg-white p-8 shadow-xl">
      <h1 className="mb-2 text-3xl font-bold text-gray-900">
        {translate('title', { name: isolateLeftToRight(customerName, locale) })}
      </h1>
      <p className="text-lg text-gray-600">
        {translate.rich('intro', {
          trip: (chunks) => <span className="font-semibold">{chunks}</span>,
          // The trip name is typed by the organisation: shown as typed.
          tripName: isolateLeftToRight(tripName, locale),
        })}
      </p>
    </div>
  );
}

interface FormActionsProps {
  isSubmitting: boolean;
  isSavingDraft: boolean;
  isAnyUploading: boolean;
  buttonColor: string;
  incompleteExtraNames: string[];
  onSaveDraft: () => void;
}

function ExtrasBlockedHint({ extraNames }: { extraNames: string[] }) {
  const translate = useTranslations('public.completeProfile.form');
  const locale = useAppLocale();
  const names = joinNames(
    extraNames.map((name) => isolateLeftToRight(name, locale)),
    locale,
  );
  return (
    <p className="mt-8 text-center text-sm text-red-600" role="alert" data-testid="extras-blocked">
      {translate('extrasBlocked', { names })}
    </p>
  );
}

function FormActions({
  isSubmitting,
  isSavingDraft,
  isAnyUploading,
  buttonColor,
  incompleteExtraNames,
  onSaveDraft,
}: FormActionsProps) {
  const isBusy = isSubmitting || isSavingDraft || isAnyUploading;
  const hasIncompleteExtras = incompleteExtraNames.length > 0;
  return (
    <>
      {hasIncompleteExtras && <ExtrasBlockedHint extraNames={incompleteExtraNames} />}
      <div
        className={`${hasIncompleteExtras ? 'mt-3' : 'mt-8'} flex flex-row justify-center gap-2 sm:gap-4`}
      >
        <DraftButton
          isSavingDraft={isSavingDraft}
          isDisabled={isBusy}
          buttonColor={buttonColor}
          onSaveDraft={onSaveDraft}
        />
        <SubmitButton
          isSubmitting={isSubmitting}
          isDisabled={isBusy || hasIncompleteExtras}
          buttonColor={buttonColor}
        />
      </div>
    </>
  );
}

interface DraftButtonProps {
  isSavingDraft: boolean;
  isDisabled: boolean;
  buttonColor: string;
  onSaveDraft: () => void;
}

function DraftButton({ isSavingDraft, isDisabled, buttonColor, onSaveDraft }: DraftButtonProps) {
  const translate = useTranslations('public.completeProfile.form');
  const translateStatus = useTranslations('common.status');
  return (
    <button
      type="button"
      onClick={onSaveDraft}
      disabled={isDisabled}
      className={`max-w-md flex-1 truncate rounded-lg px-2 py-3 text-xs font-bold transition-colors sm:w-auto sm:flex-none sm:px-6 sm:text-base lg:rounded-xl lg:text-lg ${
        isDisabled ? 'cursor-not-allowed opacity-50' : 'hover:opacity-90'
      }`}
      style={{
        border: `2px solid ${buttonColor}`,
        backgroundColor: 'transparent',
        color: buttonColor,
      }}
    >
      {isSavingDraft ? (
        <SpinnerLabel color={buttonColor} label={translateStatus('saving')} />
      ) : (
        translate('saveDraft')
      )}
    </button>
  );
}

interface SubmitButtonProps {
  isSubmitting: boolean;
  isDisabled: boolean;
  buttonColor: string;
}

function SubmitButton({ isSubmitting, isDisabled, buttonColor }: SubmitButtonProps) {
  const translate = useTranslations('public.completeProfile.form');
  const translateStatus = useTranslations('common.status');
  return (
    <button
      type="submit"
      disabled={isDisabled}
      className={`max-w-md flex-1 truncate rounded-lg px-2 py-3 text-xs font-bold text-white transition-colors sm:w-auto sm:flex-none sm:px-6 sm:text-base lg:rounded-xl lg:text-lg ${
        isDisabled ? 'cursor-not-allowed opacity-50' : 'hover:brightness-95'
      }`}
      style={{ backgroundColor: buttonColor }}
    >
      {isSubmitting ? (
        <SpinnerLabel color="white" label={translateStatus('saving')} />
      ) : (
        translate('submit')
      )}
    </button>
  );
}

interface SpinnerLabelProps {
  color: string;
  label: string;
}

function SpinnerLabel({ color, label }: SpinnerLabelProps) {
  return (
    <span className="flex items-center justify-center gap-1">
      <svg
        className="h-4 w-4 animate-spin"
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        style={{ color }}
      >
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
        />
      </svg>
      {label}
    </span>
  );
}

interface RoomAssignmentSectionProps {
  sortedPilgrims: BookingPilgrim[];
  formData: Record<string, PilgrimFormData>;
  roomInventory: Record<string, number>;
  settings: Settings;
  personTypes: PersonTypeConfig[];
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
}

function RoomAssignmentSection({
  sortedPilgrims,
  formData,
  roomInventory,
  settings,
  personTypes,
  onUpdate,
}: RoomAssignmentSectionProps) {
  const translate = useTranslations('public.completeProfile.rooms');
  const mainBookerFallback = useTranslations('pilgrims.detail.dependent')('mainBooker');
  const mainBookerPilgrim =
    sortedPilgrims.find((pilgrim) => pilgrim.type === 'main') || sortedPilgrims[0];
  const mainBookerName = resolveMainBookerName(mainBookerPilgrim, formData, mainBookerFallback);

  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-lg">
      <h2 className="mb-6 text-2xl font-semibold text-gray-900">{translate('title')}</h2>
      <div className="space-y-4">
        {sortedPilgrims.map((pilgrim, index) => (
          <RoomAssignmentRow
            key={pilgrim.id}
            pilgrim={pilgrim}
            index={index}
            formData={formData}
            roomInventory={roomInventory}
            settings={settings}
            mainBookerName={mainBookerName}
            bookingPilgrims={sortedPilgrims}
            personTypes={personTypes}
            onUpdate={onUpdate}
          />
        ))}
      </div>
    </div>
  );
}

function resolveMainBookerName(
  mainBookerPilgrim: BookingPilgrim | undefined,
  formData: Record<string, PilgrimFormData>,
  fallbackName: string,
): string {
  if (!mainBookerPilgrim) {
    return fallbackName;
  }
  const mainBookerData = formData[mainBookerPilgrim.id] || ({} as PilgrimFormData);
  const liveName = `${mainBookerData.firstName || ''} ${mainBookerData.lastName || ''}`.trim();
  if (liveName) {
    return liveName;
  }
  const dbFirst = withoutPlaceholderName(mainBookerPilgrim.first_name);
  const dbLast = withoutPlaceholderName(mainBookerPilgrim.last_name);
  return `${dbFirst} ${dbLast}`.trim() || fallbackName;
}

function resolvePilgrimDisplayName(
  pilgrim: BookingPilgrim,
  formData: Record<string, PilgrimFormData>,
  fallbackName: string,
): string {
  const pilgrimData = formData[pilgrim.id] || ({} as PilgrimFormData);
  const liveName = `${pilgrimData.firstName || ''} ${pilgrimData.lastName || ''}`.trim();
  if (liveName) {
    return liveName;
  }
  const dbFirst = withoutPlaceholderName(pilgrim.first_name);
  const dbLast = withoutPlaceholderName(pilgrim.last_name);
  return `${dbFirst} ${dbLast}`.trim() || fallbackName;
}

interface RoomAssignmentRowProps {
  pilgrim: BookingPilgrim;
  index: number;
  formData: Record<string, PilgrimFormData>;
  roomInventory: Record<string, number>;
  settings: Settings;
  mainBookerName: string;
  bookingPilgrims?: BookingPilgrim[];
  personTypes: PersonTypeConfig[];
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
}

function RoomAssignmentRow({
  pilgrim,
  index,
  formData,
  roomInventory,
  settings,
  mainBookerName,
  bookingPilgrims = [],
  personTypes,
  onUpdate,
}: RoomAssignmentRowProps) {
  const translate = useTranslations('public.completeProfile');
  const locale = useAppLocale();
  const pilgrimData = formData[pilgrim.id] || ({} as PilgrimFormData);
  const pilgrimName = resolvePilgrimDisplayName(
    pilgrim,
    formData,
    translate('form.pilgrimFallback', { number: index + 1 }),
  );
  const isRoomless = isRoomlessPilgrim(pilgrim, personTypes);
  const availableRooms = getAvailableRoomsForPilgrim({
    currentPilgrimId: pilgrim.id,
    roomInventory,
    formData,
    bookingPilgrims,
    personTypes,
  });

  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">
        {isolateLeftToRight(pilgrimName, locale)}:
      </label>
      {isRoomless ? (
        <div className="w-full px-4 py-2 text-gray-600">
          {translate('rooms.sameRoom', { name: isolateLeftToRight(mainBookerName, locale) })}
        </div>
      ) : (
        <RoomSelect
          value={pilgrimData.assignedRoom || ''}
          rooms={availableRooms}
          buttonColor={settings.buttonColor}
          onChange={(room) => onUpdate(pilgrim.id, 'assignedRoom', room)}
        />
      )}
    </div>
  );
}

interface RoomSelectProps {
  value: string;
  rooms: string[];
  buttonColor: string;
  onChange: (room: string) => void;
}

function RoomSelect({ value, rooms, buttonColor, onChange }: RoomSelectProps) {
  const translate = useTranslations('public.completeProfile.rooms');
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
      style={{ borderColor: buttonColor }}
      required
    >
      <option value="">{translate('select')}</option>
      {rooms.map((room, idx) => (
        <option key={idx} value={room}>
          {room}
        </option>
      ))}
    </select>
  );
}

function findMainBookerId(booking: Booking): string | undefined {
  return booking.booking_pilgrims?.find((pilgrim) => pilgrim.type === 'main')?.id;
}

function resolveContextMainBookerData(booking: Booking): PilgrimFormData | null {
  const context = booking.main_booker_context;
  return context ? initializePilgrimFormData(context, []) : null;
}

function prepareSubmissionData(
  formData: Record<string, PilgrimFormData>,
  booking: Booking,
): Record<string, PilgrimFormData> {
  const mainId = findMainBookerId(booking);
  const mainBookerData = mainId ? formData[mainId] : resolveContextMainBookerData(booking);
  if (!mainBookerData) {
    return { ...formData };
  }
  return applyMainBookerDataToSubmission(formData, mainBookerData, mainId ?? '');
}

interface PostToApiInput {
  url: string;
  request: FormRequest;
  pilgrims: unknown[];
  expectedVersion?: number | null;
}

async function postToApi({ url, request, pilgrims, expectedVersion }: PostToApiInput) {
  const { token, texts } = request;
  const response = await fetch(url, {
    method: 'POST',
    headers: localeHeaders(texts.locale, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      token,
      pilgrims,
      ...(typeof expectedVersion === 'number' ? { expected_version: expectedVersion } : {}),
    }),
  });
  return { response, responseData: await response.json() };
}

interface SubmitHandlerInput {
  booking: Booking;
  request: FormRequest;
  formData: Record<string, PilgrimFormData>;
  setIsSubmitting: (value: boolean) => void;
  setIsSubmitted: (value: boolean) => void;
  extrasPayloads: ExtraAssignmentPayload[];
  hasIncompleteExtras: boolean;
  setFormData: (
    updater: (prev: Record<string, PilgrimFormData>) => Record<string, PilgrimFormData>,
  ) => void;
  /** Card order, used to name pilgrims in the missing-photo error. */
  sortedPilgrims: BookingPilgrim[];
  expandPilgrims: (pilgrimIds: string[]) => void;
  onVersionConflict: () => void;
}

/** Saves the booked-extras assignment first; returns false (values kept) on failure. */
async function saveExtrasAssignment(request: FormRequest, payloads: ExtraAssignmentPayload[]) {
  if (payloads.length === 0) {
    return true;
  }
  const { token, texts } = request;
  const response = await fetch('/api/booking/extras-assignment', {
    method: 'POST',
    headers: localeHeaders(texts.locale, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ token, extras: payloads }),
  });
  if (response.ok) {
    return true;
  }
  const responseData = await response.json().catch(() => ({}));
  toast.error(responseData.error || texts.translate('form.saveError'), { duration: 5000 });
  return false;
}

const VERSION_CONFLICT_CODE = 'BOOKING_VERSION_CONFLICT';

interface CompletionRefusal {
  language?: string | null;
  code?: string;
  error?: string;
  message?: string;
  booking_pilgrim_ids?: string[];
}

function reportCompletionRefusal(deps: SubmitHandlerInput, responseData: CompletionRefusal) {
  if (responseData.code === VERSION_CONFLICT_CODE) {
    deps.onVersionConflict();
    return;
  }
  if (responseData.code === 'PASSPORT_PHOTO_MISSING') {
    const ids = responseData.booking_pilgrim_ids ?? [];
    reportMissingPhotos(deps, ids.length ? ids : findPilgrimsWithoutPhoto(deps.formData));
    return;
  }
  if (reportSpokenLanguageRefusal(deps, responseData)) {
    return;
  }
  toast.error(
    responseData.error || responseData.message || deps.request.texts.translate('form.saveError'),
    { duration: 5000 },
  );
}

/**
 * Card #647: the booking changed under the open form. The entered data is
 * saved as a draft (best effort) so it comes back after the reload.
 */
async function keepEnteredDataOnConflict(
  deps: SubmitHandlerInput,
  entered: { pilgrims: BookingPilgrim[]; submissionData: Record<string, PilgrimFormData> },
  responseData: CompletionRefusal,
): Promise<void> {
  if (responseData.code !== VERSION_CONFLICT_CODE) {
    return;
  }
  try {
    await postToApi({
      url: '/api/booking/save-draft',
      request: deps.request,
      pilgrims: buildCleanedPilgrimsForDraft(entered.pilgrims, entered.submissionData),
    });
  } catch (error) {
    console.error('[complete-profile] draft save after version conflict failed', error);
  }
}

async function executeSubmit(deps: SubmitHandlerInput): Promise<void> {
  const {
    booking,
    request,
    formData,
    extrasPayloads,
    setIsSubmitting,
    setIsSubmitted,
    setFormData,
  } = deps;
  const uploadResults = await uploadPassportFilesForPilgrims(
    booking.booking_pilgrims || [],
    formData,
    request,
  );
  setFormData((prev) => applyUploadedUrlsToFormData(prev, uploadResults));
  const updatedFormData = applyUploadedUrlsToFormData({ ...formData }, uploadResults);

  const submissionData = prepareSubmissionData(updatedFormData, booking);
  const pilgrims = booking.booking_pilgrims;
  if (!pilgrims?.length) {
    throw new Error('No pilgrims data to submit');
  }
  const cleanedPilgrims = buildCleanedPilgrimsForSubmit(pilgrims, submissionData);
  if (!(await saveExtrasAssignment(request, extrasPayloads))) {
    setIsSubmitting(false);
    return;
  }
  const { response, responseData } = await postToApi({
    url: '/api/booking/process-completion',
    request,
    pilgrims: cleanedPilgrims,
    expectedVersion: booking.version,
  });
  if (!response.ok) {
    await keepEnteredDataOnConflict(deps, { pilgrims, submissionData }, responseData);
    reportCompletionRefusal(deps, responseData);
    setIsSubmitting(false);
    return;
  }
  if (!responseData.ok) {
    throw new Error(responseData.error || 'Unknown error');
  }
  setIsSubmitted(true);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

interface DraftHandlerInput {
  booking: Booking;
  request: FormRequest;
  formData: Record<string, PilgrimFormData>;
  setIsSavingDraft: (value: boolean) => void;
  setFormData: (
    updater: (prev: Record<string, PilgrimFormData>) => Record<string, PilgrimFormData>,
  ) => void;
  onVersionConflict: () => void;
}

function reportDraftFailure(
  responseData: CompletionRefusal,
  onVersionConflict: () => void,
  saveError: string,
) {
  if (responseData.code === VERSION_CONFLICT_CODE) {
    onVersionConflict();
    return;
  }
  toast.error(responseData.error || responseData.message || saveError, { duration: 5000 });
}

async function executeSaveDraft({
  booking,
  request,
  formData,
  setIsSavingDraft,
  setFormData,
  onVersionConflict,
}: DraftHandlerInput): Promise<void> {
  const { texts } = request;
  const uploadResults = await uploadPassportFilesForPilgrims(
    booking.booking_pilgrims || [],
    formData,
    request,
  );
  setFormData((prev) => applyUploadedUrlsToFormData(prev, uploadResults));
  const updatedFormData = applyUploadedUrlsToFormData({ ...formData }, uploadResults);
  const submissionData = prepareSubmissionData(updatedFormData, booking);
  const pilgrims = booking.booking_pilgrims;
  if (!pilgrims?.length) {
    throw new Error('No pilgrims data to save');
  }
  const cleanedPilgrims = buildCleanedPilgrimsForDraft(pilgrims, submissionData);
  const { response, responseData } = await postToApi({
    url: '/api/booking/save-draft',
    request,
    pilgrims: cleanedPilgrims,
  });
  if (!response.ok) {
    reportDraftFailure(responseData, onVersionConflict, texts.translate('form.saveError'));
    setIsSavingDraft(false);
    return;
  }
  if (!responseData.ok) {
    throw new Error(responseData.error || 'Unknown error');
  }
  toast.custom(() => <SuccessToast message={texts.translate('form.draftSaved')} />, {
    duration: 5000,
  });
}

function resolveCustomerName(booking: Booking, fallbackName: string): string {
  const mainBooker =
    booking.booking_pilgrims?.find((pilgrim) => pilgrim.type === 'main') ??
    booking.main_booker_context;
  if (!mainBooker) {
    return fallbackName;
  }
  return `${mainBooker.first_name || ''} ${mainBooker.last_name || ''}`.trim() || fallbackName;
}

function resolveErrorMessage(error: unknown, texts: FormTexts): string {
  return error instanceof Error
    ? translatePilgrimMessage(error.message, texts.translateMessage)
    : texts.unexpectedError;
}

interface UseCompleteProfileFormResult {
  isSubmitted: boolean;
  isSubmitting: boolean;
  isSavingDraft: boolean;
  isAnyUploading: boolean;
  isVersionConflict: boolean;
  expandedPilgrims: Set<string>;
  formData: Record<string, PilgrimFormData>;
  showTooltip: string | null;
  sortedPilgrims: BookingPilgrim[];
  setShowTooltip: (value: string | null) => void;
  togglePilgrim: (pilgrimId: string) => void;
  updatePilgrimData: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
  handleSubmit: (e: React.FormEvent) => Promise<void>;
  handleSaveDraft: () => Promise<void>;
}

type SetPilgrimFormData = React.Dispatch<React.SetStateAction<Record<string, PilgrimFormData>>>;
type SetExpandedPilgrims = React.Dispatch<React.SetStateAction<Set<string>>>;

function makeTogglePilgrim(setExpandedPilgrims: SetExpandedPilgrims) {
  return (pilgrimId: string) => {
    setExpandedPilgrims((prev) => {
      const next = new Set(prev);
      if (next.has(pilgrimId)) {
        next.delete(pilgrimId);
      } else {
        next.add(pilgrimId);
      }
      return next;
    });
  };
}

/** A file picked for the passport copy or the passport photo (card #605) uploads right away. */
interface BackgroundUpload {
  endpoint: string;
  pendingPatch: Partial<PilgrimFormData>;
  donePatch: (url: string) => Partial<PilgrimFormData>;
  failedPatch: Partial<PilgrimFormData>;
}

const BACKGROUND_UPLOADS: Partial<Record<keyof PilgrimFormData, BackgroundUpload>> = {
  passportFile: {
    endpoint: '/api/booking/upload-draft',
    pendingPatch: { passportUploading: true, passportDocumentUrl: null },
    donePatch: (url) => ({
      passportDocumentUrl: url,
      passportFile: null,
      passportUploading: false,
    }),
    failedPatch: { passportFile: null, passportUploading: false },
  },
  passportPhotoFile: {
    endpoint: '/api/booking/upload-photo',
    pendingPatch: { passportPhotoUploading: true },
    donePatch: (url) => ({
      passportPhotoUrl: url,
      passportPhotoFile: null,
      passportPhotoUploading: false,
      passportPhotoMissing: false,
    }),
    failedPatch: { passportPhotoFile: null, passportPhotoUploading: false },
  },
};

function backgroundUploadFor(
  field: keyof PilgrimFormData,
  value: PilgrimFormData[keyof PilgrimFormData],
): BackgroundUpload | null {
  return value instanceof File ? (BACKGROUND_UPLOADS[field] ?? null) : null;
}

function makeUpdatePilgrimData(setFormData: SetPilgrimFormData, request: FormRequest) {
  return (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => {
    const upload = backgroundUploadFor(field, value);
    setFormData((prev) => {
      const nextPilgrim: PilgrimFormData = {
        ...prev[pilgrimId],
        [field]: value,
        ...(upload?.pendingPatch ?? {}),
      };
      return { ...prev, [pilgrimId]: nextPilgrim };
    });
    if (upload) {
      void uploadInBackground({ pilgrimId, file: value as File, request, setFormData, upload });
    }
  };
}

function buildUploadFormData(token: string, pilgrimId: string, file: File): FormData {
  const body = new FormData();
  body.append('token', token);
  body.append('booking_pilgrim_id', pilgrimId);
  body.append('file', file);
  return body;
}

function applyUploadResultToPilgrim(
  setFormData: SetPilgrimFormData,
  pilgrimId: string,
  patch: Partial<PilgrimFormData>,
): void {
  setFormData((prev) => {
    const previous = prev[pilgrimId];
    if (!previous) {
      return prev;
    }
    return { ...prev, [pilgrimId]: { ...previous, ...patch } };
  });
}

async function uploadInBackground(input: {
  pilgrimId: string;
  file: File;
  request: FormRequest;
  setFormData: SetPilgrimFormData;
  upload: BackgroundUpload;
}): Promise<void> {
  try {
    const tooLargeMessage = validateUploadSize(input.file);
    if (tooLargeMessage) {
      throw new Error(tooLargeMessage);
    }
    const { token, texts } = input.request;
    const res = await fetch(input.upload.endpoint, {
      method: 'POST',
      headers: localeHeaders(texts.locale),
      body: buildUploadFormData(token, input.pilgrimId, input.file),
    });
    if (!res.ok) {
      throw new Error(await readUploadErrorMessage(res, texts.uploadFailed));
    }
    const data = await res.json();
    applyUploadResultToPilgrim(
      input.setFormData,
      input.pilgrimId,
      input.upload.donePatch(data.url),
    );
  } catch (error) {
    applyUploadResultToPilgrim(input.setFormData, input.pilgrimId, input.upload.failedPatch);
    const { texts } = input.request;
    toast.error(
      error instanceof Error
        ? translatePilgrimMessage(error.message, texts.translateMessage)
        : texts.translate('form.uploadFailedRetry'),
      { duration: 5000 },
    );
  }
}

function deriveInitialExpandedPilgrims(
  booking: Booking,
  personTypes: PersonTypeConfig[],
): Set<string> {
  const sorted = sortPilgrims(booking.booking_pilgrims || [], personTypes);
  return sorted.length > 0 ? new Set([sorted[0].id]) : new Set();
}

interface CompleteProfileFormInputs {
  booking: Booking;
  token: string;
  personTypes: PersonTypeConfig[];
  extrasState: ExtrasAssignmentState;
}

type SubmitBaseDeps = Omit<SubmitHandlerInput, 'extrasPayloads' | 'hasIncompleteExtras'>;

function makeExpandPilgrims(setExpandedPilgrims: SetExpandedPilgrims) {
  return (pilgrimIds: string[]) => setExpandedPilgrims((prev) => new Set([...prev, ...pilgrimIds]));
}

function useSubmitCallback(base: SubmitBaseDeps, extrasState: ExtrasAssignmentState) {
  const extrasPayloads = extrasState.payloads;
  const hasIncompleteExtras = extrasState.incompleteExtras.length > 0;
  return useCallback(
    (e: React.FormEvent) => runSubmit(e, { ...base, extrasPayloads, hasIncompleteExtras }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `base` is rebuilt every render; its parts are listed
    [
      base.booking,
      base.request,
      base.formData,
      base.sortedPilgrims,
      extrasPayloads,
      hasIncompleteExtras,
    ],
  );
}

function usePilgrimExpansion(booking: Booking, personTypes: PersonTypeConfig[]) {
  const [expandedPilgrims, setExpandedPilgrims] = useState(() =>
    deriveInitialExpandedPilgrims(booking, personTypes),
  );
  const togglePilgrim = useMemo(() => makeTogglePilgrim(setExpandedPilgrims), []);
  const expandPilgrims = useMemo(() => makeExpandPilgrims(setExpandedPilgrims), []);
  return { expandedPilgrims, togglePilgrim, expandPilgrims };
}

function useSortedPilgrims(booking: Booking, personTypes: PersonTypeConfig[]) {
  return useMemo(
    () => sortPilgrims(booking.booking_pilgrims || [], personTypes),
    [booking.booking_pilgrims, personTypes],
  );
}

function useIsAnyUploading(formData: Record<string, PilgrimFormData>): boolean {
  return useMemo(
    () =>
      Object.values(formData).some(
        (pilgrim) => pilgrim.passportUploading || pilgrim.passportPhotoUploading,
      ),
    [formData],
  );
}

interface DraftSavingInput {
  booking: Booking;
  request: FormRequest;
  formData: Record<string, PilgrimFormData>;
  setFormData: SetPilgrimFormData;
  onVersionConflict: () => void;
}

function useDraftSaving(input: DraftSavingInput) {
  const { booking, request, formData, setFormData, onVersionConflict } = input;
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const handleSaveDraft = useCallback(
    () =>
      runSaveDraft({
        booking,
        request,
        formData,
        setIsSavingDraft,
        setFormData,
        onVersionConflict,
      }),
    [booking, request, formData, setFormData, onVersionConflict],
  );
  return { isSavingDraft, handleSaveDraft };
}

function useCompleteProfileForm({
  booking,
  token,
  personTypes,
  extrasState,
}: CompleteProfileFormInputs): UseCompleteProfileFormResult {
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isVersionConflict, setIsVersionConflict] = useState(false);
  const onVersionConflict = useCallback(() => setIsVersionConflict(true), []);
  const expansion = usePilgrimExpansion(booking, personTypes);
  const [formData, setFormData] = useState(() =>
    buildInitialFormData(booking.booking_pilgrims || [], personTypes),
  );
  const [showTooltip, setShowTooltip] = useState<string | null>(null);
  const sortedPilgrims = useSortedPilgrims(booking, personTypes);
  const isAnyUploading = useIsAnyUploading(formData);
  const request = useFormRequest(token);
  const updatePilgrimData = useMemo(() => makeUpdatePilgrimData(setFormData, request), [request]);
  const submitDeps = { booking, request, formData, setIsSubmitting, setIsSubmitted, setFormData };
  const handleSubmit = useSubmitCallback(
    { ...submitDeps, sortedPilgrims, expandPilgrims: expansion.expandPilgrims, onVersionConflict },
    extrasState,
  );
  const { isSavingDraft, handleSaveDraft } = useDraftSaving({
    booking,
    request,
    formData,
    setFormData,
    onVersionConflict,
  });
  return {
    isSubmitted,
    isSubmitting,
    isSavingDraft,
    isAnyUploading,
    isVersionConflict,
    expandedPilgrims: expansion.expandedPilgrims,
    formData,
    showTooltip,
    sortedPilgrims,
    setShowTooltip,
    togglePilgrim: expansion.togglePilgrim,
    updatePilgrimData,
    handleSubmit,
    handleSaveDraft,
  };
}

function validatePassportUploads(formData: Record<string, PilgrimFormData>): boolean {
  return Object.values(formData).every((pilgrim) => pilgrim.passportDocumentUrl !== null);
}

/** Card #605: every pilgrim, children and babies included, needs an uploaded passport photo. */
export function findPilgrimsWithoutPhoto(formData: Record<string, PilgrimFormData>): string[] {
  return Object.entries(formData)
    .filter(([, pilgrim]) => !pilgrim.passportPhotoUrl)
    .map(([pilgrimId]) => pilgrimId);
}

function markPhotosMissing(
  formData: Record<string, PilgrimFormData>,
  pilgrimIds: string[],
): Record<string, PilgrimFormData> {
  const next = { ...formData };
  for (const pilgrimId of pilgrimIds) {
    if (next[pilgrimId]) {
      next[pilgrimId] = { ...next[pilgrimId], passportPhotoMissing: true };
    }
  }
  return next;
}

export function missingPhotoMessage(names: string[], texts: FormTexts): string {
  const listed = joinNames(
    names.map((name) => isolateLeftToRight(name, texts.locale)),
    texts.locale,
  );
  return texts.translate('form.photoMissing', { names: listed });
}

function reportMissingPhotos(deps: SubmitHandlerInput, pilgrimIds: string[]): void {
  const names = deps.sortedPilgrims
    .map((pilgrim, index) => ({ pilgrim, index }))
    .filter(({ pilgrim }) => pilgrimIds.includes(pilgrim.id))
    .map(({ pilgrim, index }) =>
      resolvePilgrimDisplayName(
        pilgrim,
        deps.formData,
        deps.request.texts.translate('form.pilgrimFallback', { number: index + 1 }),
      ),
    );
  deps.setFormData((prev) => markPhotosMissing(prev, pilgrimIds));
  deps.expandPilgrims(pilgrimIds);
  toast.custom(() => <ErrorToast message={missingPhotoMessage(names, deps.request.texts)} />, {
    duration: 8000,
  });
}

async function runSubmit(e: React.FormEvent, deps: SubmitHandlerInput): Promise<void> {
  e.preventDefault();
  if (deps.hasIncompleteExtras) {
    toast.error(deps.request.texts.translate('form.assignExtrasFirst'), { duration: 5000 });
    return;
  }
  const withoutLanguage = pilgrimsMissingSpokenLanguages(deps.sortedPilgrims, deps.formData);
  if (withoutLanguage.length > 0) {
    reportMissingSpokenLanguages(deps, withoutLanguage);
    return;
  }
  if (!validatePassportUploads(deps.formData)) {
    toast.custom(
      () => <ErrorToast message={deps.request.texts.translate('form.passportCopyRequired')} />,
      {
        duration: 5000,
      },
    );
    return;
  }
  const pilgrimsWithoutPhoto = findPilgrimsWithoutPhoto(deps.formData);
  if (pilgrimsWithoutPhoto.length > 0) {
    reportMissingPhotos(deps, pilgrimsWithoutPhoto);
    return;
  }
  deps.setIsSubmitting(true);
  try {
    await executeSubmit(deps);
  } catch (error: unknown) {
    toast.error(resolveErrorMessage(error, deps.request.texts), { duration: 5000 });
    deps.setIsSubmitting(false);
  }
}

async function runSaveDraft(deps: DraftHandlerInput): Promise<void> {
  deps.setIsSavingDraft(true);
  try {
    await executeSaveDraft(deps);
  } catch (error: unknown) {
    toast.error(resolveErrorMessage(error, deps.request.texts), { duration: 5000 });
  } finally {
    deps.setIsSavingDraft(false);
  }
}

interface PilgrimCardListProps {
  sortedPilgrims: BookingPilgrim[];
  expandedPilgrims: Set<string>;
  formData: Record<string, PilgrimFormData>;
  settings: Settings;
  showTooltip: string | null;
  personTypes: PersonTypeConfig[];
  onToggle: (pilgrimId: string) => void;
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
  onShowTooltip: (pilgrimId: string | null) => void;
}

function PilgrimCardList({
  sortedPilgrims,
  expandedPilgrims,
  formData,
  settings,
  showTooltip,
  personTypes,
  onToggle,
  onUpdate,
  onShowTooltip,
}: PilgrimCardListProps) {
  return (
    <div className="mb-8 space-y-8">
      {sortedPilgrims.map((pilgrim, index) => (
        <CompleteProfilePilgrimCard
          key={pilgrim.id}
          pilgrim={pilgrim}
          index={index}
          isExpanded={expandedPilgrims.has(pilgrim.id)}
          pilgrimData={formData[pilgrim.id] || ({} as PilgrimFormData)}
          settings={settings}
          showTooltip={showTooltip}
          personTypes={personTypes}
          onToggle={onToggle}
          onUpdate={onUpdate}
          onShowTooltip={onShowTooltip}
        />
      ))}
    </div>
  );
}

interface ProfileFormProps {
  booking: Booking;
  settings: Settings;
  sortedPilgrims: BookingPilgrim[];
  expandedPilgrims: Set<string>;
  formData: Record<string, PilgrimFormData>;
  showTooltip: string | null;
  isSubmitting: boolean;
  isSavingDraft: boolean;
  isAnyUploading: boolean;
  sections: React.ReactNode;
  notices: React.ReactNode;
  incompleteExtraNames: string[];
  personTypes: PersonTypeConfig[];
  onToggle: (pilgrimId: string) => void;
  onUpdate: (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => void;
  onShowTooltip: (pilgrimId: string | null) => void;
  onSubmit: (e: React.FormEvent) => Promise<void>;
  onSaveDraft: () => Promise<void>;
}

interface RoomSectionProps {
  roomInventory: Record<string, number>;
  sortedPilgrims: BookingPilgrim[];
  formData: Record<string, PilgrimFormData>;
  settings: Settings;
  personTypes: PersonTypeConfig[];
  onUpdate: ProfileFormProps['onUpdate'];
}

function renderRoomSection({
  roomInventory,
  sortedPilgrims,
  formData,
  settings,
  personTypes,
  onUpdate,
}: RoomSectionProps) {
  if (Object.keys(roomInventory).length === 0) {
    return null;
  }
  return (
    <RoomAssignmentSection
      sortedPilgrims={sortedPilgrims}
      formData={formData}
      roomInventory={roomInventory}
      settings={settings}
      personTypes={personTypes}
      onUpdate={onUpdate}
    />
  );
}

interface RoomSectionInput extends Omit<RoomSectionProps, 'roomInventory'> {
  booking: Booking;
}

function useRoomSection({
  booking,
  sortedPilgrims,
  formData,
  settings,
  personTypes,
  onUpdate,
}: RoomSectionInput): React.ReactNode {
  const roomInventory = useMemo(
    () => calculateRoomInventory(booking.room_selection),
    [booking.room_selection],
  );
  return renderRoomSection({
    roomInventory,
    sortedPilgrims,
    formData,
    settings,
    personTypes,
    onUpdate,
  });
}

function tripNameOf(booking: Booking, fallbackName: string): string {
  return booking.trip?.trip_name || fallbackName;
}

function BookingWelcomeCard({ booking }: { booking: Booking }) {
  const translate = useTranslations('public.completeProfile.welcome');
  return (
    <WelcomeCard
      customerName={resolveCustomerName(booking, translate('customerFallback'))}
      tripName={tripNameOf(booking, translate('tripFallback'))}
    />
  );
}

function ProfileForm({
  booking,
  settings,
  sortedPilgrims,
  expandedPilgrims,
  formData,
  showTooltip,
  isSubmitting,
  isSavingDraft,
  isAnyUploading,
  sections,
  notices,
  incompleteExtraNames,
  personTypes,
  onToggle,
  onUpdate,
  onShowTooltip,
  onSubmit,
  onSaveDraft,
}: ProfileFormProps) {
  return (
    <div className="p-8">
      <form onSubmit={onSubmit}>
        <BookingWelcomeCard booking={booking} />
        {notices}
        <PilgrimCardList
          sortedPilgrims={sortedPilgrims}
          expandedPilgrims={expandedPilgrims}
          formData={formData}
          settings={settings}
          showTooltip={showTooltip}
          personTypes={personTypes}
          onToggle={onToggle}
          onUpdate={onUpdate}
          onShowTooltip={onShowTooltip}
        />
        {sections}
        <FormActions
          isSubmitting={isSubmitting}
          isSavingDraft={isSavingDraft}
          isAnyUploading={isAnyUploading}
          buttonColor={settings.buttonColor}
          incompleteExtraNames={incompleteExtraNames}
          onSaveDraft={onSaveDraft}
        />
      </form>
    </div>
  );
}

const NO_EXTRAS: BookedExtraAssignment[] = [];
const NO_STAYS: UpgradeStay[] = [];

interface ExtrasSectionInput {
  extrasState: ExtrasAssignmentState;
  formState: UseCompleteProfileFormResult;
  settings: Settings;
  upgradeStays: UpgradeStay[];
}

function FormExtrasSection(props: ExtrasSectionInput & { personTypes: PersonTypeConfig[] }) {
  const { extrasState, formState, settings, personTypes, upgradeStays } = props;
  const translate = useTranslations('public.completeProfile');
  const pilgrims = formState.sortedPilgrims.map((pilgrim, index) => {
    const data = formState.formData[pilgrim.id];
    return {
      id: pilgrim.id,
      name: resolvePilgrimDisplayName(
        pilgrim,
        formState.formData,
        translate('form.pilgrimFallback', { number: index + 1 }),
      ),
      firstName: data?.firstName || withoutPlaceholderName(pilgrim.first_name),
      lastName: data?.lastName || withoutPlaceholderName(pilgrim.last_name),
      hasBed: !isRoomlessPilgrim(pilgrim, personTypes),
      isMainBooker: pilgrim.type === 'main',
    };
  });
  return (
    <ExtrasAssignmentSection
      manualExtras={extrasState.manualExtras}
      automaticExtras={extrasState.automaticExtras}
      pilgrims={pilgrims}
      upgradeStays={upgradeStays}
      quantities={extrasState.quantities}
      settings={settings}
      onChange={extrasState.change}
    />
  );
}

/** The persons' stored names, placeholders such as "Mede-reiziger" included. */
function describePartialNames(
  formState: UseCompleteProfileFormResult,
  translate: Translate,
): string[] {
  return formState.sortedPilgrims.map((pilgrim, index) => {
    const name = `${pilgrim.first_name || ''} ${pilgrim.last_name || ''}`.trim();
    return name || translate('form.pilgrimFallback', { number: index + 1 });
  });
}

function FormNotices(input: {
  formState: UseCompleteProfileFormResult;
  settings: Settings;
  isPartial: boolean;
}) {
  const translate = useTranslations('public.completeProfile');
  return (
    <>
      {input.isPartial && (
        <PartialTokenHeading names={describePartialNames(input.formState, translate)} />
      )}
    </>
  );
}

interface FormSectionsInput extends ExtrasSectionInput {
  booking: Booking;
  personTypes: CompleteProfileFormProps['personTypes'];
}

function FormSections({ booking, personTypes, ...extras }: FormSectionsInput) {
  const { formState, settings } = extras;
  const roomSection = useRoomSection({
    booking,
    sortedPilgrims: formState.sortedPilgrims,
    formData: formState.formData,
    settings,
    personTypes,
    onUpdate: formState.updatePilgrimData,
  });
  return (
    <>
      {roomSection}
      <FormExtrasSection {...extras} personTypes={personTypes} />
      {/* #650: next to the save buttons the person just pressed, not at the top. */}
      {extras.formState.isVersionConflict && (
        <VersionConflictNotice buttonColor={extras.settings.buttonColor} />
      )}
    </>
  );
}

export default function CompleteProfileForm({
  booking,
  token,
  settings,
  organization,
  personTypes,
  extras = NO_EXTRAS,
  upgradeStays = NO_STAYS,
  isPartial = false,
}: CompleteProfileFormProps) {
  const pilgrims = booking.booking_pilgrims ?? [];
  const bedCount = pilgrims.filter((pilgrim) => !isRoomlessPilgrim(pilgrim, personTypes)).length;
  const extrasState = useExtrasAssignment(extras, pilgrims.length, bedCount);
  const formState = useCompleteProfileForm({ booking, token, personTypes, extrasState });
  if (formState.isSubmitted) {
    return <SuccessView email={organization.email} phone={organization.phone} />;
  }

  return (
    <ProfileForm
      booking={booking}
      settings={settings}
      sortedPilgrims={formState.sortedPilgrims}
      expandedPilgrims={formState.expandedPilgrims}
      formData={formState.formData}
      showTooltip={formState.showTooltip}
      isSubmitting={formState.isSubmitting}
      isSavingDraft={formState.isSavingDraft}
      isAnyUploading={formState.isAnyUploading}
      sections={
        <FormSections
          booking={booking}
          personTypes={personTypes}
          extrasState={extrasState}
          formState={formState}
          settings={settings}
          upgradeStays={upgradeStays}
        />
      }
      notices={<FormNotices formState={formState} settings={settings} isPartial={isPartial} />}
      incompleteExtraNames={extrasState.incompleteExtras.map((extra) => extra.extra_name)}
      personTypes={personTypes}
      onToggle={formState.togglePilgrim}
      onUpdate={formState.updatePilgrimData}
      onShowTooltip={formState.setShowTooltip}
      onSubmit={formState.handleSubmit}
      onSaveDraft={formState.handleSaveDraft}
    />
  );
}
