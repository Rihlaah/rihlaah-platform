'use client';

import { useCallback, useMemo, useState } from 'react';

import { CheckCircle } from 'lucide-react';
import { toast } from 'sonner';

import { DEFAULT_COUNTRY_CODE } from '@/lib/constants/country-codes';
import { personTypeByName, roomPlacesFor } from '@/lib/services/booking/pricing/person-type-lookup';
import { readUploadErrorMessage } from '@/lib/utils/backend-error-message';
import { validateUploadSize } from '@/lib/utils/prepare-upload-file';
import { ErrorToast } from '@/components/ui/ErrorToast';
import { SuccessToast } from '@/components/ui/SuccessToast';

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
  /** Card #647: the link covers only the persons in `booking.booking_pilgrims`. */
  isPartial?: boolean;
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

function filterPlaceholderName(name: string | null | undefined): string {
  if (!name) {
    return '';
  }
  const trimmedName = name.trim();
  if (
    trimmedName === 'Mede-reiziger' ||
    trimmedName === '(nog invullen)' ||
    trimmedName === '(Nog invullen)'
  ) {
    return '';
  }
  return trimmedName;
}

function parseMedicalConditions(medisch: string | null): string[] {
  if (!medisch) {
    return [];
  }
  try {
    const parsed = JSON.parse(medisch);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
    return [];
  } catch {
    return [];
  }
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
    firstName: filterPlaceholderName(pilgrim.first_name),
    lastName: filterPlaceholderName(pilgrim.last_name),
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
    ...spokenLanguagesPayload(pilgrimFormData),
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
    ...spokenLanguagesPayload(pilgrimFormData),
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
  token: string,
): Promise<{ bookingPilgrimId: string; url: string }> {
  const formDataToSend = new FormData();
  formDataToSend.append('token', token);
  formDataToSend.append('booking_pilgrim_id', bookingPilgrim.id);
  formDataToSend.append('file', passportFile);
  const tooLargeMessage = validateUploadSize(passportFile);
  if (tooLargeMessage) {
    throw new Error(tooLargeMessage);
  }
  const res = await fetch('/api/booking/upload-draft', { method: 'POST', body: formDataToSend });
  if (!res.ok) {
    throw new Error(await readUploadErrorMessage(res, 'Upload mislukt'));
  }
  const data = await res.json();
  return { bookingPilgrimId: bookingPilgrim.id, url: data.url };
}

async function uploadPassportFilesForPilgrims(
  bookingPilgrims: BookingPilgrim[],
  formData: Record<string, PilgrimFormData>,
  token: string,
): Promise<{ bookingPilgrimId: string; url: string }[]> {
  const uploadPromises = bookingPilgrims
    .filter((bookingPilgrim) => {
      const pilgrimFormData = formData[bookingPilgrim.id];
      return pilgrimFormData?.passportFile && !pilgrimFormData.passportDocumentUrl;
    })
    .map((bookingPilgrim) =>
      uploadSinglePassport(bookingPilgrim, formData[bookingPilgrim.id].passportFile!, token),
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

function buildContactLine(email: string | null, phone: string | null): string {
  if (email && phone) {
    return `via ${email} of ${phone}`;
  }
  if (email) {
    return `via ${email}`;
  }
  if (phone) {
    return `via ${phone}`;
  }
  return '';
}

function SuccessView({ email, phone }: SuccessViewProps) {
  const contactLine = buildContactLine(email, phone);
  return (
    <div className="flex min-h-[500px] flex-col justify-center p-12 text-center">
      <div className="mb-6 flex justify-center">
        <CheckCircle className="h-24 w-24 text-green-500" />
      </div>
      <h1 className="mb-4 text-3xl font-bold text-gray-900">Djazaka Allahu khayran!</h1>
      <p className="text-lg leading-relaxed text-gray-600">
        Bedankt voor het invullen van uw gegevens. We hebben alle informatie ontvangen en zullen
        deze verwerken.
      </p>
      <p className="mt-4 text-lg leading-relaxed text-gray-600">
        Heeft u nog vragen omtrent uw reis, aarzel dan niet om contact met ons op te nemen
        {contactLine ? ` ${contactLine}` : ''}.
      </p>
    </div>
  );
}

interface WelcomeCardProps {
  customerName: string;
  tripName: string;
}

function WelcomeCard({ customerName, tripName }: WelcomeCardProps) {
  return (
    <div className="mb-8 rounded-[32px] bg-white p-8 shadow-xl">
      <h1 className="mb-2 text-3xl font-bold text-gray-900">Welkom, {customerName}</h1>
      <p className="text-lg text-gray-600">
        Vul hieronder de gegevens in voor jouw reis naar{' '}
        <span className="font-semibold">{tripName}</span>.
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
  return (
    <p className="mt-8 text-center text-sm text-red-600" role="alert" data-testid="extras-blocked">
      Wijs eerst alle geboekte stuks toe voordat u de gegevens opslaat: {extraNames.join(', ')}.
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
        <SpinnerLabel color={buttonColor} label="Opslaan..." />
      ) : (
        'Tussentijds opslaan'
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
  return (
    <button
      type="submit"
      disabled={isDisabled}
      className={`max-w-md flex-1 truncate rounded-lg px-2 py-3 text-xs font-bold text-white transition-colors sm:w-auto sm:flex-none sm:px-6 sm:text-base lg:rounded-xl lg:text-lg ${
        isDisabled ? 'cursor-not-allowed opacity-50' : 'hover:brightness-95'
      }`}
      style={{ backgroundColor: buttonColor }}
    >
      {isSubmitting ? <SpinnerLabel color="white" label="Opslaan..." /> : 'Gegevens opslaan'}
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
  const mainBookerPilgrim =
    sortedPilgrims.find((pilgrim) => pilgrim.type === 'main') || sortedPilgrims[0];
  const mainBookerName = resolveMainBookerName(mainBookerPilgrim, formData);

  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-lg">
      <h2 className="mb-6 text-2xl font-semibold text-gray-900">Wie slaapt in welke kamer?</h2>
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
): string {
  if (!mainBookerPilgrim) {
    return 'de hoofdboeker';
  }
  const mainBookerData = formData[mainBookerPilgrim.id] || ({} as PilgrimFormData);
  const liveName = `${mainBookerData.firstName || ''} ${mainBookerData.lastName || ''}`.trim();
  if (liveName) {
    return liveName;
  }
  const dbFirst = filterPlaceholderName(mainBookerPilgrim.first_name);
  const dbLast = filterPlaceholderName(mainBookerPilgrim.last_name);
  return `${dbFirst} ${dbLast}`.trim() || 'de hoofdboeker';
}

function resolvePilgrimDisplayName(
  pilgrim: BookingPilgrim,
  index: number,
  formData: Record<string, PilgrimFormData>,
): string {
  const pilgrimData = formData[pilgrim.id] || ({} as PilgrimFormData);
  const liveName = `${pilgrimData.firstName || ''} ${pilgrimData.lastName || ''}`.trim();
  if (liveName) {
    return liveName;
  }
  const dbFirst = filterPlaceholderName(pilgrim.first_name);
  const dbLast = filterPlaceholderName(pilgrim.last_name);
  return `${dbFirst} ${dbLast}`.trim() || `Pelgrim ${index + 1}`;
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
  const pilgrimData = formData[pilgrim.id] || ({} as PilgrimFormData);
  const pilgrimName = resolvePilgrimDisplayName(pilgrim, index, formData);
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
      <label className="text-base font-medium text-gray-700 lg:pt-3">{pilgrimName}:</label>
      {isRoomless ? (
        <div className="w-full px-4 py-2 text-gray-600">Zelfde kamer als {mainBookerName}</div>
      ) : (
        <select
          value={pilgrimData.assignedRoom || ''}
          onChange={(e) => onUpdate(pilgrim.id, 'assignedRoom', e.target.value)}
          className="w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-amber-500"
          style={{ borderColor: settings.buttonColor }}
          required
        >
          <option value="">Selecteer kamer...</option>
          {availableRooms.map((room, idx) => (
            <option key={idx} value={room}>
              {room}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

const GENERIC_SAVE_ERROR = 'Er is een fout opgetreden bij het opslaan van de gegevens';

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
  token: string;
  pilgrims: unknown[];
  expectedVersion?: number | null;
}

async function postToApi({ url, token, pilgrims, expectedVersion }: PostToApiInput) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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
  token: string;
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
async function saveExtrasAssignment(token: string, payloads: ExtraAssignmentPayload[]) {
  if (payloads.length === 0) {
    return true;
  }
  const response = await fetch('/api/booking/extras-assignment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, extras: payloads }),
  });
  if (response.ok) {
    return true;
  }
  const responseData = await response.json().catch(() => ({}));
  toast.error(responseData.error || GENERIC_SAVE_ERROR, { duration: 5000 });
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
  toast.error(responseData.error || responseData.message || GENERIC_SAVE_ERROR, {
    duration: 5000,
  });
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
      token: deps.token,
      pilgrims: buildCleanedPilgrimsForDraft(entered.pilgrims, entered.submissionData),
    });
  } catch (error) {
    console.error('[complete-profile] draft save after version conflict failed', error);
  }
}

async function executeSubmit(deps: SubmitHandlerInput): Promise<void> {
  const { booking, token, formData, extrasPayloads, setIsSubmitting, setIsSubmitted, setFormData } =
    deps;
  const uploadResults = await uploadPassportFilesForPilgrims(
    booking.booking_pilgrims || [],
    formData,
    token,
  );
  setFormData((prev) => applyUploadedUrlsToFormData(prev, uploadResults));
  const updatedFormData = applyUploadedUrlsToFormData({ ...formData }, uploadResults);

  const submissionData = prepareSubmissionData(updatedFormData, booking);
  const pilgrims = booking.booking_pilgrims;
  if (!pilgrims?.length) {
    throw new Error('No pilgrims data to submit');
  }
  const cleanedPilgrims = buildCleanedPilgrimsForSubmit(pilgrims, submissionData);
  if (!(await saveExtrasAssignment(token, extrasPayloads))) {
    setIsSubmitting(false);
    return;
  }
  const { response, responseData } = await postToApi({
    url: '/api/booking/process-completion',
    token,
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
  token: string;
  formData: Record<string, PilgrimFormData>;
  setIsSavingDraft: (value: boolean) => void;
  setFormData: (
    updater: (prev: Record<string, PilgrimFormData>) => Record<string, PilgrimFormData>,
  ) => void;
  onVersionConflict: () => void;
}

function reportDraftFailure(responseData: CompletionRefusal, onVersionConflict: () => void) {
  if (responseData.code === VERSION_CONFLICT_CODE) {
    onVersionConflict();
    return;
  }
  toast.error(responseData.error || responseData.message || GENERIC_SAVE_ERROR, {
    duration: 5000,
  });
}

async function executeSaveDraft({
  booking,
  token,
  formData,
  setIsSavingDraft,
  setFormData,
  onVersionConflict,
}: DraftHandlerInput): Promise<void> {
  const uploadResults = await uploadPassportFilesForPilgrims(
    booking.booking_pilgrims || [],
    formData,
    token,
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
    token,
    pilgrims: cleanedPilgrims,
  });
  if (!response.ok) {
    reportDraftFailure(responseData, onVersionConflict);
    setIsSavingDraft(false);
    return;
  }
  if (!responseData.ok) {
    throw new Error(responseData.error || 'Unknown error');
  }
  toast.custom(
    () => (
      <SuccessToast message="Gegevens tijdelijk opgeslagen. Je kunt later terugkomen via de link in je e-mail." />
    ),
    { duration: 5000 },
  );
}

function resolveCustomerName(booking: Booking): string {
  const mainBooker =
    booking.booking_pilgrims?.find((pilgrim) => pilgrim.type === 'main') ??
    booking.main_booker_context;
  if (!mainBooker) {
    return 'Geachte klant';
  }
  return `${mainBooker.first_name || ''} ${mainBooker.last_name || ''}`.trim() || 'Geachte klant';
}

const UNEXPECTED_ERROR_MESSAGE = 'Er is een onverwachte fout opgetreden. Probeer het opnieuw.';

function resolveErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : UNEXPECTED_ERROR_MESSAGE;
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

function makeUpdatePilgrimData(setFormData: SetPilgrimFormData, token: string) {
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
      void uploadInBackground({ pilgrimId, file: value as File, token, setFormData, upload });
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
  token: string;
  setFormData: SetPilgrimFormData;
  upload: BackgroundUpload;
}): Promise<void> {
  try {
    const tooLargeMessage = validateUploadSize(input.file);
    if (tooLargeMessage) {
      throw new Error(tooLargeMessage);
    }
    const res = await fetch(input.upload.endpoint, {
      method: 'POST',
      body: buildUploadFormData(input.token, input.pilgrimId, input.file),
    });
    if (!res.ok) {
      throw new Error(await readUploadErrorMessage(res, 'Upload mislukt'));
    }
    const data = await res.json();
    applyUploadResultToPilgrim(
      input.setFormData,
      input.pilgrimId,
      input.upload.donePatch(data.url),
    );
  } catch (error) {
    applyUploadResultToPilgrim(input.setFormData, input.pilgrimId, input.upload.failedPatch);
    toast.error(error instanceof Error ? error.message : 'Upload mislukt. Probeer het opnieuw.', {
      duration: 5000,
    });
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
      base.token,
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

function useIsAnyUploading(formData: Record<string, PilgrimFormData>): boolean {
  return useMemo(
    () =>
      Object.values(formData).some(
        (pilgrim) => pilgrim.passportUploading || pilgrim.passportPhotoUploading,
      ),
    [formData],
  );
}

function useCompleteProfileForm({
  booking,
  token,
  personTypes,
  extrasState,
}: CompleteProfileFormInputs): UseCompleteProfileFormResult {
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isVersionConflict, setIsVersionConflict] = useState(false);
  const onVersionConflict = useCallback(() => setIsVersionConflict(true), []);
  const expansion = usePilgrimExpansion(booking, personTypes);
  const [formData, setFormData] = useState(() =>
    buildInitialFormData(booking.booking_pilgrims || [], personTypes),
  );
  const [showTooltip, setShowTooltip] = useState<string | null>(null);
  const sortedPilgrims = useMemo(
    () => sortPilgrims(booking.booking_pilgrims || [], personTypes),
    [booking.booking_pilgrims, personTypes],
  );
  const isAnyUploading = useIsAnyUploading(formData);
  const updatePilgrimData = useMemo(() => makeUpdatePilgrimData(setFormData, token), [token]);
  const submitDeps = { booking, token, formData, setIsSubmitting, setIsSubmitted, setFormData };
  const handleSubmit = useSubmitCallback(
    { ...submitDeps, sortedPilgrims, expandPilgrims: expansion.expandPilgrims, onVersionConflict },
    extrasState,
  );
  const handleSaveDraft = useCallback(
    () =>
      runSaveDraft({ booking, token, formData, setIsSavingDraft, setFormData, onVersionConflict }),
    [booking, token, formData, onVersionConflict],
  );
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

export function missingPhotoMessage(names: string[]): string {
  return `Pasfoto ontbreekt voor: ${names.join(', ')}. Upload een pasfoto voor iedere pelgrim voordat u opslaat.`;
}

function reportMissingPhotos(deps: SubmitHandlerInput, pilgrimIds: string[]): void {
  const names = deps.sortedPilgrims
    .map((pilgrim, index) => ({ pilgrim, index }))
    .filter(({ pilgrim }) => pilgrimIds.includes(pilgrim.id))
    .map(({ pilgrim, index }) => resolvePilgrimDisplayName(pilgrim, index, deps.formData));
  deps.setFormData((prev) => markPhotosMissing(prev, pilgrimIds));
  deps.expandPilgrims(pilgrimIds);
  toast.custom(() => <ErrorToast message={missingPhotoMessage(names)} />, { duration: 8000 });
}

async function runSubmit(e: React.FormEvent, deps: SubmitHandlerInput): Promise<void> {
  e.preventDefault();
  if (deps.hasIncompleteExtras) {
    toast.error('Wijs eerst alle geboekte extra’s toe aan reizigers.', { duration: 5000 });
    return;
  }
  const withoutLanguage = pilgrimsMissingSpokenLanguages(deps.formData);
  if (withoutLanguage.length > 0) {
    reportMissingSpokenLanguages(deps, withoutLanguage);
    return;
  }
  if (!validatePassportUploads(deps.formData)) {
    toast.custom(
      () => (
        <ErrorToast message="Upload een kopie van het paspoort voor iedere pelgrim voordat u opslaat." />
      ),
      { duration: 5000 },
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
    toast.error(resolveErrorMessage(error), { duration: 5000 });
    deps.setIsSubmitting(false);
  }
}

async function runSaveDraft(deps: DraftHandlerInput): Promise<void> {
  deps.setIsSavingDraft(true);
  try {
    await executeSaveDraft(deps);
  } catch (error: unknown) {
    toast.error(resolveErrorMessage(error), { duration: 5000 });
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

function tripNameOf(booking: Booking): string {
  return booking.trip?.trip_name || 'Reis';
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
        <WelcomeCard customerName={resolveCustomerName(booking)} tripName={tripNameOf(booking)} />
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

function renderExtrasSection(
  extrasState: ExtrasAssignmentState,
  formState: UseCompleteProfileFormResult,
  settings: Settings,
): React.ReactNode {
  const pilgrims = formState.sortedPilgrims.map((pilgrim, index) => ({
    id: pilgrim.id,
    name: resolvePilgrimDisplayName(pilgrim, index, formState.formData),
  }));
  return (
    <ExtrasAssignmentSection
      manualExtras={extrasState.manualExtras}
      automaticExtras={extrasState.automaticExtras}
      pilgrims={pilgrims}
      quantities={extrasState.quantities}
      settings={settings}
      onChange={extrasState.change}
    />
  );
}

/** The persons' stored names, placeholders such as "Mede-reiziger" included. */
function describePartialNames(formState: UseCompleteProfileFormResult): string[] {
  return formState.sortedPilgrims.map((pilgrim, index) => {
    const name = `${pilgrim.first_name || ''} ${pilgrim.last_name || ''}`.trim();
    return name || `Pelgrim ${index + 1}`;
  });
}

function renderNotices(input: {
  formState: UseCompleteProfileFormResult;
  settings: Settings;
  isPartial: boolean;
}): React.ReactNode {
  return (
    <>
      {input.formState.isVersionConflict && (
        <VersionConflictNotice buttonColor={input.settings.buttonColor} />
      )}
      {input.isPartial && <PartialTokenHeading names={describePartialNames(input.formState)} />}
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
  isPartial = false,
}: CompleteProfileFormProps) {
  const extrasState = useExtrasAssignment(extras, booking.booking_pilgrims?.length ?? 0);
  const formState = useCompleteProfileForm({ booking, token, personTypes, extrasState });
  const roomSection = useRoomSection({
    booking,
    sortedPilgrims: formState.sortedPilgrims,
    formData: formState.formData,
    settings,
    personTypes,
    onUpdate: formState.updatePilgrimData,
  });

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
        <>
          {roomSection}
          {renderExtrasSection(extrasState, formState, settings)}
        </>
      }
      notices={renderNotices({ formState, settings, isPartial })}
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
