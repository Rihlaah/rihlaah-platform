'use client';

import { useEffect, useState } from 'react';

import { CheckCircle } from 'lucide-react';
import { toast } from 'sonner';

import CompleteProfilePilgrimCard from './CompleteProfilePilgrimCard';

import type { BookingPilgrim, PilgrimFormData, Settings } from './CompleteProfilePilgrimCard';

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
}

const PILGRIM_TYPE_ORDER: Record<string, number> = {
  Volwassene: 1,
  Volwassenen: 1,
  Kind: 2,
  Kinderen: 2,
  Baby: 3,
  "Baby's": 3,
};

function comparePilgrims(pilgrimA: BookingPilgrim, pilgrimB: BookingPilgrim): number {
  if (pilgrimA.type === 'main') {
    return -1;
  }
  if (pilgrimB.type === 'main') {
    return 1;
  }
  const orderA = PILGRIM_TYPE_ORDER[pilgrimA.person_type_label || 'Volwassene'] || 1;
  const orderB = PILGRIM_TYPE_ORDER[pilgrimB.person_type_label || 'Volwassene'] || 1;
  return orderA - orderB;
}

function sortPilgrims(pilgrims: BookingPilgrim[]): BookingPilgrim[] {
  return [...pilgrims].sort(comparePilgrims);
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
    diet: '',
    medicalCondition: parseMedicalConditions(pilgrim.medical_conditions),
    wheelchair: pilgrim.wheelchair ?? false,
    assignedRoom: pilgrim.preferred_roomtype || '',
    emergencyContactName: pilgrim.emergency_contact_name || '',
    emergencyContactPhone: pilgrim.emergency_contact_mobile || '',
    emergencyContactRelation: pilgrim.emergency_contact_relationship || '',
  };
}

function initializePilgrimFormData(pilgrim: BookingPilgrim): PilgrimFormData {
  return {
    ...initializePilgrimPersonalData(pilgrim),
    ...initializePilgrimDocumentData(pilgrim),
    useMainBookerData: false,
    useMainBookerAddress: false,
    useMainBookerEmergencyContact: false,
  };
}

function buildInitialFormData(pilgrims: BookingPilgrim[]): Record<string, PilgrimFormData> {
  const initialData: Record<string, PilgrimFormData> = {};
  pilgrims.forEach((pilgrim) => {
    initialData[pilgrim.id] = initializePilgrimFormData(pilgrim);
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

function applyMainBookerAddressToSubmission(
  pilgrim: PilgrimFormData,
  mainBookerData: PilgrimFormData,
) {
  pilgrim.address = mainBookerData.address;
  pilgrim.postalCode = mainBookerData.postalCode;
  pilgrim.city = mainBookerData.city;
}

function applyMainBookerEmergencyToSubmission(
  pilgrim: PilgrimFormData,
  mainBookerData: PilgrimFormData,
) {
  pilgrim.emergencyContactName = mainBookerData.emergencyContactName;
  pilgrim.emergencyContactPhone = mainBookerData.emergencyContactPhone;
  pilgrim.emergencyContactRelation = mainBookerData.emergencyContactRelation;
}

function applyMainBookerDataToSubmission(
  submissionData: Record<string, PilgrimFormData>,
  mainBookerData: PilgrimFormData,
  mainBookerId: string,
) {
  Object.keys(submissionData).forEach((pilgrimId) => {
    if (pilgrimId === mainBookerId) {
      return;
    }
    const pilgrim = submissionData[pilgrimId];
    if (pilgrim.useMainBookerAddress) {
      applyMainBookerAddressToSubmission(pilgrim, mainBookerData);
    }
    if (pilgrim.useMainBookerEmergencyContact) {
      applyMainBookerEmergencyToSubmission(pilgrim, mainBookerData);
    }
  });
}

function cleanPilgrimForSubmit(bookingPilgrim: BookingPilgrim, pilgrimFormData: PilgrimFormData) {
  return {
    booking_pilgrim_id: bookingPilgrim.id,
    first_name: cleanString(pilgrimFormData.firstName),
    last_name: cleanString(pilgrimFormData.lastName),
    birthdate: cleanString(pilgrimFormData.birthdate),
    gender: cleanString(pilgrimFormData.gender),
    nationality: cleanString(pilgrimFormData.nationality),
    email: cleanString(pilgrimFormData.email),
    phone: cleanString(pilgrimFormData.phone),
    address: cleanString(pilgrimFormData.address),
    postal_code: cleanString(pilgrimFormData.postalCode),
    city: cleanString(pilgrimFormData.city),
    passport_number: cleanString(pilgrimFormData.passportNumber),
    passport_expiry_date: cleanString(pilgrimFormData.passportExpiry),
    visa_status: null,
    medical_conditions: cleanArray(pilgrimFormData.medicalCondition),
    wheelchair_usage: pilgrimFormData.wheelchair,
    preferred_roomtype: cleanString(pilgrimFormData.assignedRoom),
    auth_user_id: null,
    emergency_contact_name: cleanString(pilgrimFormData.emergencyContactName),
    emergency_contact_mobile: cleanString(pilgrimFormData.emergencyContactPhone),
    emergency_contact_relationship: cleanString(pilgrimFormData.emergencyContactRelation),
    preferred_contact_method: null,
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
  const res = await fetch('/api/booking/upload-draft', { method: 'POST', body: formDataToSend });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Upload mislukt');
  }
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
}

function getAvailableRoomsForPilgrim({
  currentPilgrimId,
  roomInventory,
  formData,
  bookingPilgrims,
}: RoomAvailabilityInput): string[] {
  if (Object.keys(roomInventory).length === 0) {
    return [];
  }

  const babyPilgrimIds = new Set(
    bookingPilgrims
      .filter((pilgrim) => (pilgrim.person_type_label || '').toLowerCase().includes('baby'))
      .map((pilgrim) => pilgrim.id),
  );

  const selectedByOthers: Record<string, number> = {};
  Object.entries(formData).forEach(([pilgrimId, data]) => {
    if (pilgrimId === currentPilgrimId || babyPilgrimIds.has(pilgrimId)) {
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

function SuccessView() {
  return (
    <div className="flex min-h-[500px] flex-col justify-center p-12 text-center">
      <div className="mb-6 flex justify-center">
        <CheckCircle className="h-24 w-24 text-green-500" />
      </div>
      <h1 className="mb-4 text-3xl font-bold text-gray-900">Djazaka Allahu khayran!</h1>
      <p className="text-lg leading-relaxed text-gray-600">
        Bedankt voor het invullen van uw gegevens. We hebben alle informatie ontvangen en zullen
        deze verwerken. U ontvangt binnenkort een bevestiging per e-mail.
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
  buttonColor: string;
  onSaveDraft: () => void;
}

function FormActions({ isSubmitting, isSavingDraft, buttonColor, onSaveDraft }: FormActionsProps) {
  const isDisabled = isSubmitting || isSavingDraft;
  return (
    <div className="mt-8 flex flex-row justify-center gap-2 sm:gap-4">
      <DraftButton
        isSavingDraft={isSavingDraft}
        isDisabled={isDisabled}
        buttonColor={buttonColor}
        onSaveDraft={onSaveDraft}
      />
      <SubmitButton isSubmitting={isSubmitting} isDisabled={isDisabled} buttonColor={buttonColor} />
    </div>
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
  onUpdate,
}: RoomAssignmentRowProps) {
  const pilgrimData = formData[pilgrim.id] || ({} as PilgrimFormData);
  const pilgrimName = resolvePilgrimDisplayName(pilgrim, index, formData);
  const isBaby = (pilgrim.person_type_label || '').toLowerCase().includes('baby');
  const availableRooms = getAvailableRoomsForPilgrim({
    currentPilgrimId: pilgrim.id,
    roomInventory,
    formData,
    bookingPilgrims,
  });

  return (
    <div className="flex flex-col gap-2 lg:grid lg:grid-cols-[30%_60%] lg:items-start lg:gap-4">
      <label className="text-base font-medium text-gray-700 lg:pt-3">{pilgrimName}:</label>
      {isBaby ? (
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

function prepareSubmissionData(
  formData: Record<string, PilgrimFormData>,
  booking: Booking,
): Record<string, PilgrimFormData> {
  const submissionData = { ...formData };
  const mainId = findMainBookerId(booking);
  const mainBookerData = mainId ? submissionData[mainId] : null;
  if (mainBookerData && mainId) {
    applyMainBookerDataToSubmission(submissionData, mainBookerData, mainId);
  }
  return submissionData;
}

async function postToApi(url: string, token: string, cleanedPilgrims: unknown[]) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, pilgrims: cleanedPilgrims }),
  });
  return { response, responseData: await response.json() };
}

interface SubmitHandlerInput {
  booking: Booking;
  token: string;
  formData: Record<string, PilgrimFormData>;
  setIsSubmitting: (value: boolean) => void;
  setIsSubmitted: (value: boolean) => void;
  setFormData: (
    updater: (prev: Record<string, PilgrimFormData>) => Record<string, PilgrimFormData>,
  ) => void;
}

async function executeSubmit({
  booking,
  token,
  formData,
  setIsSubmitting,
  setIsSubmitted,
  setFormData,
}: SubmitHandlerInput): Promise<void> {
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
  const { response, responseData } = await postToApi(
    '/api/booking/process-completion',
    token,
    cleanedPilgrims,
  );
  if (!response.ok) {
    toast.error(responseData.error || responseData.message || GENERIC_SAVE_ERROR, {
      duration: 5000,
    });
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
}

async function executeSaveDraft({
  booking,
  token,
  formData,
  setIsSavingDraft,
  setFormData,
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
  const { response, responseData } = await postToApi(
    '/api/booking/save-draft',
    token,
    cleanedPilgrims,
  );
  if (!response.ok) {
    toast.error(responseData.error || responseData.message || GENERIC_SAVE_ERROR, {
      duration: 5000,
    });
    setIsSavingDraft(false);
    return;
  }
  if (!responseData.ok) {
    throw new Error(responseData.error || 'Unknown error');
  }
  toast.success(
    'Gegevens tijdelijk opgeslagen. Je kunt later terugkomen via de link in je e-mail.',
    { duration: 5000 },
  );
}

function resolveCustomerName(booking: Booking): string {
  const mainBooker = booking.booking_pilgrims?.find((pilgrim) => pilgrim.type === 'main');
  if (!mainBooker) {
    return 'Geachte klant';
  }
  return `${mainBooker.first_name || ''} ${mainBooker.last_name || ''}`.trim() || 'Geachte klant';
}

interface EmergencySyncDeps {
  mainBookerId: string | undefined;
  mainBookerEmergencyName: string | undefined;
  mainBookerEmergencyPhone: string | undefined;
  mainBookerEmergencyRelation: string | undefined;
  pilgrImEmergencyCheckboxStates: string;
  sortedPilgrims: BookingPilgrim[];
  setFormData: React.Dispatch<React.SetStateAction<Record<string, PilgrimFormData>>>;
}

interface EmergencyContactSource {
  naam: string;
  mobile: string;
  relatie: string;
}

interface EmergencyContactUpdateInput {
  prev: Record<string, PilgrimFormData>;
  source: EmergencyContactSource;
  mainBookerId: string;
  sortedPilgrims: BookingPilgrim[];
  checkboxStates: boolean[];
}

function applyEmergencyContactToFormData({
  prev,
  source,
  mainBookerId,
  sortedPilgrims,
  checkboxStates,
}: EmergencyContactUpdateInput): Record<string, PilgrimFormData> {
  let hasChanges = false;
  const updated = { ...prev };
  sortedPilgrims.forEach((pilgrim, index) => {
    if (pilgrim.id === mainBookerId || !checkboxStates[index]) {
      return;
    }
    const pilgrimData = prev[pilgrim.id];
    if (!pilgrimData) {
      return;
    }
    const alreadySynced =
      pilgrimData.emergencyContactName === source.naam &&
      pilgrimData.emergencyContactPhone === source.mobile &&
      pilgrimData.emergencyContactRelation === source.relatie;
    if (alreadySynced) {
      return;
    }
    hasChanges = true;
    updated[pilgrim.id] = {
      ...pilgrimData,
      emergencyContactName: source.naam,
      emergencyContactPhone: source.mobile,
      emergencyContactRelation: source.relatie,
    };
  });
  return hasChanges ? updated : prev;
}

function useEmergencyContactSync({
  mainBookerId,
  mainBookerEmergencyName,
  mainBookerEmergencyPhone,
  mainBookerEmergencyRelation,
  pilgrImEmergencyCheckboxStates,
  sortedPilgrims,
  setFormData,
}: EmergencySyncDeps) {
  useEffect(() => {
    if (!mainBookerId) {
      return;
    }
    const source: EmergencyContactSource = {
      naam: mainBookerEmergencyName || '',
      mobile: mainBookerEmergencyPhone || '',
      relatie: mainBookerEmergencyRelation || '',
    };
    const checkboxStates = JSON.parse(pilgrImEmergencyCheckboxStates) as boolean[];
    setFormData((prev) =>
      applyEmergencyContactToFormData({
        prev,
        source,
        mainBookerId,
        sortedPilgrims,
        checkboxStates,
      }),
    );
  }, [
    mainBookerId,
    mainBookerEmergencyName,
    mainBookerEmergencyPhone,
    mainBookerEmergencyRelation,
    pilgrImEmergencyCheckboxStates,
    sortedPilgrims,
    setFormData,
  ]);
}

const UNEXPECTED_ERROR_MESSAGE = 'Er is een onverwachte fout opgetreden. Probeer het opnieuw.';

function resolveErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : UNEXPECTED_ERROR_MESSAGE;
}

interface UseCompleteProfileFormResult {
  isSubmitted: boolean;
  isSubmitting: boolean;
  isSavingDraft: boolean;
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

function makeUpdatePilgrimData(setFormData: SetPilgrimFormData) {
  return (
    pilgrimId: string,
    field: keyof PilgrimFormData,
    value: PilgrimFormData[keyof PilgrimFormData],
  ) => {
    setFormData((prev) => ({ ...prev, [pilgrimId]: { ...prev[pilgrimId], [field]: value } }));
  };
}

interface HandleSubmitDeps {
  booking: Booking;
  token: string;
  formData: Record<string, PilgrimFormData>;
  setIsSubmitting: React.Dispatch<React.SetStateAction<boolean>>;
  setIsSubmitted: React.Dispatch<React.SetStateAction<boolean>>;
  setFormData: SetPilgrimFormData;
}

function makeHandleSubmit({
  booking,
  token,
  formData,
  setIsSubmitting,
  setIsSubmitted,
  setFormData,
}: HandleSubmitDeps) {
  return async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await executeSubmit({
        booking,
        token,
        formData,
        setIsSubmitting,
        setIsSubmitted,
        setFormData,
      });
    } catch (error: unknown) {
      toast.error(resolveErrorMessage(error), { duration: 5000 });
      setIsSubmitting(false);
    }
  };
}

interface HandleSaveDraftDeps {
  booking: Booking;
  token: string;
  formData: Record<string, PilgrimFormData>;
  setIsSavingDraft: React.Dispatch<React.SetStateAction<boolean>>;
  setFormData: SetPilgrimFormData;
}

function makeHandleSaveDraft({
  booking,
  token,
  formData,
  setIsSavingDraft,
  setFormData,
}: HandleSaveDraftDeps) {
  return async () => {
    setIsSavingDraft(true);
    try {
      await executeSaveDraft({ booking, token, formData, setIsSavingDraft, setFormData });
    } catch (error: unknown) {
      toast.error(resolveErrorMessage(error), { duration: 5000 });
    } finally {
      setIsSavingDraft(false);
    }
  };
}

function deriveInitialExpandedPilgrims(booking: Booking): Set<string> {
  const sorted = sortPilgrims(booking.booking_pilgrims || []);
  return sorted.length > 0 ? new Set([sorted[0].id]) : new Set();
}

interface EmergencyContactSyncForFormInput {
  formData: Record<string, PilgrimFormData>;
  sortedPilgrims: BookingPilgrim[];
  setFormData: SetPilgrimFormData;
}

function useEmergencyContactSyncForForm({
  formData,
  sortedPilgrims,
  setFormData,
}: EmergencyContactSyncForFormInput): void {
  const mainBookerId = sortedPilgrims.find((pilgrim) => pilgrim.type === 'main')?.id;
  useEmergencyContactSync({
    mainBookerId,
    mainBookerEmergencyName: formData[mainBookerId ?? '']?.emergencyContactName,
    mainBookerEmergencyPhone: formData[mainBookerId ?? '']?.emergencyContactPhone,
    mainBookerEmergencyRelation: formData[mainBookerId ?? '']?.emergencyContactRelation,
    pilgrImEmergencyCheckboxStates: JSON.stringify(
      sortedPilgrims.map((pilgrim) => formData[pilgrim.id]?.useMainBookerEmergencyContact),
    ),
    sortedPilgrims,
    setFormData,
  });
}

function useCompleteProfileForm(booking: Booking, token: string): UseCompleteProfileFormResult {
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [expandedPilgrims, setExpandedPilgrims] = useState(() =>
    deriveInitialExpandedPilgrims(booking),
  );
  const [formData, setFormData] = useState(() =>
    buildInitialFormData(booking.booking_pilgrims || []),
  );
  const [showTooltip, setShowTooltip] = useState<string | null>(null);
  const sortedPilgrims = sortPilgrims(booking.booking_pilgrims || []);
  useEmergencyContactSyncForForm({ formData, sortedPilgrims, setFormData });
  const handleSubmitDeps: HandleSubmitDeps = {
    booking,
    token,
    formData,
    setIsSubmitting,
    setIsSubmitted,
    setFormData,
  };
  return {
    isSubmitted,
    isSubmitting,
    isSavingDraft,
    expandedPilgrims,
    formData,
    showTooltip,
    sortedPilgrims,
    setShowTooltip,
    togglePilgrim: makeTogglePilgrim(setExpandedPilgrims),
    updatePilgrimData: makeUpdatePilgrimData(setFormData),
    handleSubmit: makeHandleSubmit(handleSubmitDeps),
    handleSaveDraft: makeHandleSaveDraft({
      booking,
      token,
      formData,
      setIsSavingDraft,
      setFormData,
    }),
  };
}

interface PilgrimCardListProps {
  sortedPilgrims: BookingPilgrim[];
  expandedPilgrims: Set<string>;
  formData: Record<string, PilgrimFormData>;
  settings: Settings;
  showTooltip: string | null;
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
  roomInventory: Record<string, number>;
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
  onUpdate: ProfileFormProps['onUpdate'];
}

function renderRoomSection({
  roomInventory,
  sortedPilgrims,
  formData,
  settings,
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
      onUpdate={onUpdate}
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
  roomInventory,
  onToggle,
  onUpdate,
  onShowTooltip,
  onSubmit,
  onSaveDraft,
}: ProfileFormProps) {
  return (
    <div className="p-8">
      <form onSubmit={onSubmit}>
        <WelcomeCard
          customerName={resolveCustomerName(booking)}
          tripName={booking.trip?.trip_name || 'Reis'}
        />
        <PilgrimCardList
          sortedPilgrims={sortedPilgrims}
          expandedPilgrims={expandedPilgrims}
          formData={formData}
          settings={settings}
          showTooltip={showTooltip}
          onToggle={onToggle}
          onUpdate={onUpdate}
          onShowTooltip={onShowTooltip}
        />
        {renderRoomSection({ roomInventory, sortedPilgrims, formData, settings, onUpdate })}
        <FormActions
          isSubmitting={isSubmitting}
          isSavingDraft={isSavingDraft}
          buttonColor={settings.buttonColor}
          onSaveDraft={onSaveDraft}
        />
      </form>
    </div>
  );
}

export default function CompleteProfileForm({
  booking,
  token,
  settings,
  organization: _organization,
}: CompleteProfileFormProps) {
  const {
    isSubmitted,
    isSubmitting,
    isSavingDraft,
    expandedPilgrims,
    formData,
    showTooltip,
    sortedPilgrims,
    setShowTooltip,
    togglePilgrim,
    updatePilgrimData,
    handleSubmit,
    handleSaveDraft,
  } = useCompleteProfileForm(booking, token);

  if (isSubmitted) {
    return <SuccessView />;
  }

  return (
    <ProfileForm
      booking={booking}
      settings={settings}
      sortedPilgrims={sortedPilgrims}
      expandedPilgrims={expandedPilgrims}
      formData={formData}
      showTooltip={showTooltip}
      isSubmitting={isSubmitting}
      isSavingDraft={isSavingDraft}
      roomInventory={calculateRoomInventory(booking.room_selection)}
      onToggle={togglePilgrim}
      onUpdate={updatePilgrimData}
      onShowTooltip={setShowTooltip}
      onSubmit={handleSubmit}
      onSaveDraft={handleSaveDraft}
    />
  );
}
