'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import { getBookingsByDiscountCode } from '@/lib/actions/organizer/discount-codes';
import { discountCodeDay, dutchToday } from '@/lib/helpers/discount-code-day';
import { formatDateNumericDutch } from '@/lib/utils/date-utils';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import StandardModal from '@/components/modals/StandardModal';

import type { BookingWithMainBooker } from '@/lib/actions/organizer/discount-code-types';
import type { DiscountCodeFormData, DiscountCodeWithTrips, Trip } from '@/lib/types';

interface DiscountCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: DiscountCodeFormData) => Promise<void>;
  onDelete?: (codeId: string) => Promise<void>;
  editingCode: DiscountCodeWithTrips | null;
  trips: Trip[];
  saving: boolean;
  organizationId?: string;
}

const EMPTY_FORM_DATA: DiscountCodeFormData = {
  code: '',
  value: 0,
  discount_type: 'fixed',
  discount_scope: 'total',
  applies_to_all_trips: true,
  is_active: true,
  min_booking_amount: null,
  max_uses: null,
  starts_at: null,
  expires_at: null,
  trip_ids: [],
};

function buildFormDataFromCode(code: DiscountCodeWithTrips): DiscountCodeFormData {
  return {
    code: code.code,
    value: code.value,
    discount_type: code.discount_type,
    discount_scope: code.discount_scope,
    applies_to_all_trips: code.applies_to_all_trips,
    is_active: code.is_active ?? true,
    min_booking_amount: code.min_booking_amount,
    max_uses: code.max_uses,
    starts_at: code.starts_at || null,
    expires_at: code.expires_at || null,
    trip_ids: code.trips?.map((trip) => trip.id) || [],
  };
}

function formatDateForInput(dateString?: string | null): string {
  if (!dateString) {
    return '';
  }
  return discountCodeDay(dateString) ?? '';
}

function validateValueField(formData: DiscountCodeFormData): string | null {
  if (formData.value <= 0) {
    return 'Waarde moet groter zijn dan 0';
  }
  if (formData.discount_type === 'percentage' && formData.value > 100) {
    return 'Percentage mag niet hoger zijn dan 100%';
  }
  return null;
}

function validateDateRange(formData: DiscountCodeFormData): string | null {
  const startsOn = discountCodeDay(formData.starts_at);
  const expiresOn = discountCodeDay(formData.expires_at);
  if (!startsOn || !expiresOn) {
    return null;
  }
  if (expiresOn < startsOn) {
    return 'Einddatum moet na de startdatum liggen';
  }
  return null;
}

// Only a new code is held to this: an existing code may already have expired.
function validateEndDateNotInPast(formData: DiscountCodeFormData): string | null {
  const expiresOn = discountCodeDay(formData.expires_at);
  if (expiresOn && expiresOn < dutchToday()) {
    return 'Einddatum mag niet in het verleden liggen';
  }
  return null;
}

function validateFormData(
  formData: DiscountCodeFormData,
  isEditing: boolean,
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!formData.code.trim()) {
    errors.code = 'Code is verplicht';
  }

  const valueError = validateValueField(formData);
  if (valueError) {
    errors.value = valueError;
  }

  if (!formData.applies_to_all_trips && (!formData.trip_ids || formData.trip_ids.length === 0)) {
    errors.trip_ids = 'Selecteer minimaal één reis';
  }

  const dateError =
    validateDateRange(formData) ?? (isEditing ? null : validateEndDateNotInPast(formData));
  if (dateError) {
    errors.expires_at = dateError;
  }

  return errors;
}

function BookingsLoadingSkeleton() {
  return (
    <div className="py-8 text-center">
      <div className="animate-pulse">
        <div className="mx-auto mb-4 h-4 w-1/4 rounded bg-gray-200"></div>
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-16 rounded bg-gray-100"></div>
          ))}
        </div>
      </div>
    </div>
  );
}

function BookingsEmptyState() {
  return (
    <div className="py-12 text-center">
      <svg
        className="mx-auto h-12 w-12 text-gray-400"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
        />
      </svg>
      <p className="mt-4 text-base text-gray-500">Deze code is nog niet gebruikt</p>
    </div>
  );
}

const currencyFormatter = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });

function BookingsTable({
  bookings,
  onBookingClick,
}: {
  bookings: BookingWithMainBooker[];
  onBookingClick: (bookingId: string) => void;
}) {
  return (
    <div className="flex-1 overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-center text-base font-medium tracking-wider text-gray-500 uppercase">
              Boekingsnummer
            </th>
            <th className="px-6 py-3 text-center text-base font-medium tracking-wider text-gray-500 uppercase">
              Totaalbedrag
            </th>
            <th className="py-3 pr-6 pl-2 text-center text-base font-medium tracking-wider text-gray-500 uppercase"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 bg-white">
          {bookings.map((booking) => (
            <tr
              key={booking.id}
              className="cursor-pointer transition-colors hover:bg-gray-50"
              onClick={() => onBookingClick(booking.id)}
            >
              <td className="px-6 py-4 text-center text-base font-medium whitespace-nowrap text-gray-900">
                {booking.booking_number}
              </td>
              <td className="px-6 py-4 text-center text-base whitespace-nowrap text-gray-900">
                {currencyFormatter.format(booking.total_amount)}
              </td>
              <td className="py-4 pr-6 pl-2 text-center text-base whitespace-nowrap text-gray-900">
                <Image
                  src="/icons/Arrow_icon.png"
                  alt="Navigeer"
                  width={40}
                  height={40}
                  className="ml-auto"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BookingsTabContent({
  loadingBookings,
  bookingsError,
  bookings,
  onBookingClick,
}: {
  loadingBookings: boolean;
  bookingsError: string | null;
  bookings: BookingWithMainBooker[];
  onBookingClick: (bookingId: string) => void;
}) {
  if (loadingBookings) {
    return <BookingsLoadingSkeleton />;
  }
  if (bookingsError) {
    return (
      <div className="py-8 text-center">
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-red-800">{bookingsError}</p>
        </div>
      </div>
    );
  }
  if (bookings.length === 0) {
    return <BookingsEmptyState />;
  }
  return <BookingsTable bookings={bookings} onBookingClick={onBookingClick} />;
}

interface SettingsFormProps {
  formData: DiscountCodeFormData;
  errors: Record<string, string>;
  trips: Trip[];
  onFormDataChange: (data: DiscountCodeFormData) => void;
  onSubmit: (e: React.FormEvent) => void;
}

function CodeField({
  formData,
  errors,
  onFormDataChange,
}: Pick<SettingsFormProps, 'formData' | 'errors' | 'onFormDataChange'>) {
  const handleCodeChange = (value: string) => {
    const noSpacesValue = value.replace(/\s/g, '');
    onFormDataChange({ ...formData, code: noSpacesValue.toUpperCase() });
  };

  return (
    <div>
      <label className="mb-2 block text-base font-medium text-gray-700">
        Code <span className="text-red-500">*</span>
      </label>
      <input
        type="text"
        value={formData.code}
        onChange={(e) => handleCodeChange(e.target.value)}
        className={`w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 ${
          errors.code ? 'border-red-500' : 'border-gray-300'
        }`}
        placeholder="BIJVOORBEELD2026"
        required
      />
      {errors.code && <p className="mt-1 text-sm text-red-600">{errors.code}</p>}
    </div>
  );
}

function TripMultiSelect({
  formData,
  errors,
  trips,
  onFormDataChange,
}: Pick<SettingsFormProps, 'formData' | 'errors' | 'trips' | 'onFormDataChange'>) {
  return (
    <div className="mt-4">
      <select
        multiple
        value={formData.trip_ids || []}
        onChange={(e) => {
          const selected = Array.from(e.target.selectedOptions, (option) => option.value);
          onFormDataChange({ ...formData, trip_ids: selected });
        }}
        className={`min-h-[120px] w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 ${
          errors.trip_ids ? 'border-red-500' : 'border-gray-300'
        }`}
        size={5}
      >
        {trips.map((trip) => (
          <option key={trip.id} value={trip.id}>
            {trip.trip_name} ({formatDateNumericDutch(trip.start_date)})
          </option>
        ))}
      </select>
      {errors.trip_ids && <p className="mt-1 text-sm text-red-600">{errors.trip_ids}</p>}
      <p className="mt-1 text-sm text-gray-500">
        Houd Ctrl (Cmd op Mac) ingedrukt om meerdere reizen te selecteren
      </p>
    </div>
  );
}

function TripSelectionField({
  formData,
  errors,
  trips,
  onFormDataChange,
}: Pick<SettingsFormProps, 'formData' | 'errors' | 'trips' | 'onFormDataChange'>) {
  return (
    <div>
      <label className="mb-3 block text-base font-medium text-gray-700">
        Koppeling Reizen <span className="text-red-500">*</span>
      </label>
      <div className="space-y-3">
        <label className="flex items-center">
          <input
            type="radio"
            name="applies_to_all_trips"
            checked={formData.applies_to_all_trips}
            onChange={() =>
              onFormDataChange({ ...formData, applies_to_all_trips: true, trip_ids: [] })
            }
            className="mr-2 h-4 w-4 text-yellow-400 focus:ring-yellow-400"
          />
          <span className="text-base text-gray-700">Alle reizen</span>
        </label>
        <label className="flex items-center">
          <input
            type="radio"
            name="applies_to_all_trips"
            checked={!formData.applies_to_all_trips}
            onChange={() => onFormDataChange({ ...formData, applies_to_all_trips: false })}
            className="mr-2 h-4 w-4 text-yellow-400 focus:ring-yellow-400"
          />
          <span className="text-base text-gray-700">Specifieke reizen</span>
        </label>
      </div>
      {!formData.applies_to_all_trips && (
        <TripMultiSelect
          formData={formData}
          errors={errors}
          trips={trips}
          onFormDataChange={onFormDataChange}
        />
      )}
    </div>
  );
}

function DiscountValueField({
  formData,
  errors,
  onFormDataChange,
}: Pick<SettingsFormProps, 'formData' | 'errors' | 'onFormDataChange'>) {
  return (
    <div>
      <label className="mb-2 block text-base font-medium text-gray-700">
        Waarde <span className="text-red-500">*</span>
      </label>
      <input
        type="number"
        step="0.01"
        min="0"
        max={formData.discount_type === 'percentage' ? '100' : undefined}
        value={formData.value || ''}
        onChange={(e) => onFormDataChange({ ...formData, value: parseFloat(e.target.value) || 0 })}
        className={`h-[42px] w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 ${
          errors.value ? 'border-red-500' : 'border-gray-300'
        }`}
        placeholder={formData.discount_type === 'percentage' ? '10' : '50'}
        required
      />
      {errors.value && <p className="mt-1 text-sm text-red-600">{errors.value}</p>}
      <p className="mt-1 text-sm text-gray-500">
        {formData.discount_type === 'percentage' ? 'Percentage (0-100)' : "Bedrag in euro's"}
      </p>
    </div>
  );
}

function DiscountDetailsFields({
  formData,
  errors,
  onFormDataChange,
}: Pick<SettingsFormProps, 'formData' | 'errors' | 'onFormDataChange'>) {
  return (
    <div className="grid grid-cols-3 gap-4">
      <div>
        <label className="mb-2 block text-base font-medium text-gray-700">
          Type <span className="text-red-500">*</span>
        </label>
        <select
          value={formData.discount_type}
          onChange={(e) =>
            onFormDataChange({
              ...formData,
              discount_type: e.target.value as 'fixed' | 'percentage',
            })
          }
          className="h-[42px] w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
        >
          <option value="fixed">Vast bedrag (€)</option>
          <option value="percentage">Percentage (%)</option>
        </select>
      </div>
      <div>
        <label className="mb-2 block text-base font-medium text-gray-700">
          Scope <span className="text-red-500">*</span>
        </label>
        <select
          value={formData.discount_scope}
          onChange={(e) =>
            onFormDataChange({ ...formData, discount_scope: e.target.value as 'total' | 'per_pax' })
          }
          className="h-[42px] w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
        >
          <option value="total">Totaalbedrag boeking</option>
          <option value="per_pax">Per Persoon</option>
        </select>
      </div>
      <DiscountValueField formData={formData} errors={errors} onFormDataChange={onFormDataChange} />
    </div>
  );
}

function LimitsFields({
  formData,
  onFormDataChange,
}: Pick<SettingsFormProps, 'formData' | 'onFormDataChange'>) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <div>
        <label className="mb-2 block text-base font-medium text-gray-700">Min. besteding (€)</label>
        <input
          type="number"
          step="0.01"
          min="0"
          value={formData.min_booking_amount || ''}
          onChange={(e) =>
            onFormDataChange({
              ...formData,
              min_booking_amount: e.target.value ? parseFloat(e.target.value) : null,
            })
          }
          className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          placeholder="Geen minimum"
        />
      </div>
      <div>
        <label className="mb-2 block text-base font-medium text-gray-700">
          Maximaal aantal keer te gebruiken
        </label>
        <input
          type="number"
          min="1"
          value={formData.max_uses || ''}
          onChange={(e) =>
            onFormDataChange({
              ...formData,
              max_uses: e.target.value ? parseInt(e.target.value) : null,
            })
          }
          className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          placeholder="Onbeperkt"
        />
      </div>
    </div>
  );
}

function ValidityPeriodFields({
  formData,
  errors,
  onFormDataChange,
}: Pick<SettingsFormProps, 'formData' | 'errors' | 'onFormDataChange'>) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <div>
        <label className="mb-2 block text-base font-medium text-gray-700">
          Startdatum (leeg = vandaag)
        </label>
        <input
          type="date"
          value={formatDateForInput(formData.starts_at)}
          onChange={(e) => onFormDataChange({ ...formData, starts_at: e.target.value || null })}
          className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
        />
      </div>
      <div>
        <label className="mb-2 block text-base font-medium text-gray-700">Einddatum</label>
        <input
          type="date"
          value={formatDateForInput(formData.expires_at)}
          onChange={(e) => onFormDataChange({ ...formData, expires_at: e.target.value || null })}
          className={`w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 ${
            errors.expires_at ? 'border-red-500' : 'border-gray-300'
          }`}
        />
        {errors.expires_at && <p className="mt-1 text-sm text-red-600">{errors.expires_at}</p>}
      </div>
    </div>
  );
}

function ActiveStatusToggle({
  formData,
  onFormDataChange,
}: Pick<SettingsFormProps, 'formData' | 'onFormDataChange'>) {
  return (
    <div>
      <label className="flex items-center space-x-3">
        <input
          type="checkbox"
          checked={formData.is_active ?? true}
          onChange={(e) => onFormDataChange({ ...formData, is_active: e.target.checked })}
          className="h-4 w-4 rounded border-gray-300 text-yellow-400 focus:ring-yellow-400"
        />
        <span className="text-base font-medium text-gray-700">Code activeren</span>
      </label>
      <p className="mt-1 ml-7 text-base text-gray-500">
        Als dit uit staat, kan de code niet gebruikt worden, ongeacht de datum. Gedeactiveerde codes
        kunnen dezelfde naam hebben als andere gedeactiveerde codes.
      </p>
    </div>
  );
}

function SettingsForm({ formData, errors, trips, onFormDataChange, onSubmit }: SettingsFormProps) {
  return (
    <form id="discount-code-form" onSubmit={onSubmit} className="flex-1 space-y-6">
      <CodeField formData={formData} errors={errors} onFormDataChange={onFormDataChange} />
      <TripSelectionField
        formData={formData}
        errors={errors}
        trips={trips}
        onFormDataChange={onFormDataChange}
      />
      <DiscountDetailsFields
        formData={formData}
        errors={errors}
        onFormDataChange={onFormDataChange}
      />
      <LimitsFields formData={formData} onFormDataChange={onFormDataChange} />
      <ValidityPeriodFields
        formData={formData}
        errors={errors}
        onFormDataChange={onFormDataChange}
      />
      <ActiveStatusToggle formData={formData} onFormDataChange={onFormDataChange} />
    </form>
  );
}

function getSubmitButtonLabel(saving: boolean, isEditing: boolean): string {
  if (saving) {
    return 'Opslaan...';
  }
  return isEditing ? 'Bijwerken' : 'Aanmaken';
}

function ModalTabBar({
  activeTab,
  usedCount,
  onTabChange,
}: {
  activeTab: 'instellingen' | 'boekingen';
  usedCount: number;
  onTabChange: (tab: 'instellingen' | 'boekingen') => void;
}) {
  const tabClass = (tab: string) =>
    `flex-1 px-4 py-2 text-lg font-medium ${
      activeTab === tab
        ? 'border-b-2 border-[#b38944] text-gray-900'
        : 'text-gray-500 hover:text-gray-700'
    }`;

  return (
    <div className="mt-6 mb-6 border-b border-gray-200">
      <nav className="flex w-full">
        <button
          type="button"
          onClick={() => onTabChange('instellingen')}
          className={tabClass('instellingen')}
        >
          Instellingen
        </button>
        <button
          type="button"
          onClick={() => onTabChange('boekingen')}
          className={tabClass('boekingen')}
        >
          Boekingen ({usedCount})
        </button>
      </nav>
    </div>
  );
}

function ModalActionButtons({
  editingCode,
  onDelete,
  onClose,
  saving,
  deleting,
  onShowDeleteConfirmation,
}: {
  editingCode: DiscountCodeWithTrips | null;
  onDelete?: (codeId: string) => Promise<void>;
  onClose: () => void;
  saving: boolean;
  deleting: boolean;
  onShowDeleteConfirmation: () => void;
}) {
  return (
    <div className="mt-4 flex items-center justify-between border-t border-gray-200 pt-4">
      <div>
        {editingCode && onDelete && (
          <button
            type="button"
            onClick={onShowDeleteConfirmation}
            className="rounded-lg bg-red-600 px-6 py-2 text-white transition-colors hover:bg-red-700"
            disabled={saving || deleting}
          >
            Verwijderen
          </button>
        )}
      </div>
      <div className="flex space-x-4">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-gray-100 px-6 py-2 font-medium text-gray-700 transition-colors hover:bg-gray-200"
          disabled={saving || deleting}
        >
          Annuleren
        </button>
        <button
          type="submit"
          form="discount-code-form"
          disabled={saving || deleting}
          className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-white transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {getSubmitButtonLabel(saving, !!editingCode)}
        </button>
      </div>
    </div>
  );
}

function useBookingsTab(editingCode: DiscountCodeWithTrips | null, organizationId?: string) {
  const [bookings, setBookings] = useState<BookingWithMainBooker[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);

  const loadBookingsData = useCallback(async () => {
    if (!editingCode?.id || !organizationId) {
      return;
    }
    try {
      setLoadingBookings(true);
      setBookingsError(null);
      const result = await getBookingsByDiscountCode(editingCode.id, organizationId);
      if (!result.success) {
        throw new Error(result.error || 'Fout bij ophalen van boekingen');
      }
      setBookings(result.data || []);
    } catch (fetchError: unknown) {
      const message =
        fetchError instanceof Error ? fetchError.message : 'Er is een fout opgetreden';
      setBookingsError(message);
    } finally {
      setLoadingBookings(false);
    }
  }, [editingCode?.id, organizationId]);

  const reset = useCallback(() => {
    setBookings([]);
    setBookingsError(null);
  }, []);

  return { bookings, loadingBookings, bookingsError, loadBookingsData, reset };
}

interface UseDiscountCodeModalParams {
  editingCode: DiscountCodeWithTrips | null;
  isOpen: boolean;
  organizationId?: string;
  onClose: () => void;
  onSave: (data: DiscountCodeFormData) => Promise<void>;
  onDelete?: (codeId: string) => Promise<void>;
}

async function submitDiscountCodeForm(params: {
  ev: React.FormEvent;
  formData: DiscountCodeFormData;
  isEditing: boolean;
  setErrors: (errors: Record<string, string>) => void;
  onSave: (data: DiscountCodeFormData) => Promise<void>;
}) {
  params.ev.preventDefault();
  const newErrors = validateFormData(params.formData, params.isEditing);
  if (Object.keys(newErrors).length > 0) {
    params.setErrors(newErrors);
    return;
  }
  params.setErrors({});
  await params.onSave(params.formData);
}

async function executeDiscountCodeDeletion(params: {
  editingCode: DiscountCodeWithTrips | null;
  onDelete: ((codeId: string) => Promise<void>) | undefined;
  setDeleting: (d: boolean) => void;
  setShowDeleteConfirmation: (s: boolean) => void;
  setDeleteError: (message: string | null) => void;
}) {
  if (!params.editingCode?.id || !params.onDelete) {
    return;
  }
  try {
    params.setDeleting(true);
    params.setDeleteError(null);
    await params.onDelete(params.editingCode.id);
    params.setShowDeleteConfirmation(false);
  } catch (err: unknown) {
    params.setDeleteError(
      err instanceof Error ? err.message : 'Er is een fout opgetreden bij het verwijderen',
    );
  } finally {
    params.setDeleting(false);
  }
}

function useDiscountCodeFormReset(
  editingCode: DiscountCodeWithTrips | null,
  isOpen: boolean,
  resetBookings: () => void,
) {
  // Lazy-initialize from editingCode: the parent fully unmounts this modal on
  // close, so every edit-open is a fresh mount where prevKey below already
  // matches the initial props — the reset effect never fires on mount.
  const [formData, setFormData] = useState<DiscountCodeFormData>(() =>
    editingCode ? buildFormDataFromCode(editingCode) : EMPTY_FORM_DATA,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<'instellingen' | 'boekingen'>('instellingen');
  const [prevKey, setPrevKey] = useState({ id: editingCode?.id, isOpen });

  if (editingCode?.id !== prevKey.id || isOpen !== prevKey.isOpen) {
    setPrevKey({ id: editingCode?.id, isOpen });
    setFormData(editingCode ? buildFormDataFromCode(editingCode) : EMPTY_FORM_DATA);
    setErrors({});
    setActiveTab('instellingen');
    resetBookings();
  }

  return { formData, setFormData, errors, setErrors, activeTab, setActiveTab };
}

function useLoadBookingsOnTabSwitch(params: {
  activeTab: string;
  editingCodeId: string | undefined;
  organizationId?: string;
  loadBookingsData: () => void;
}) {
  const { activeTab, editingCodeId, organizationId, loadBookingsData } = params;
  useEffect(() => {
    if (activeTab === 'boekingen' && editingCodeId && organizationId) {
      loadBookingsData();
    }
  }, [activeTab, editingCodeId, organizationId, loadBookingsData]);
}

function buildDiscountCodeHandlers(params: {
  onClose: () => void;
  router: ReturnType<typeof useRouter>;
  formData: DiscountCodeFormData;
  setErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onSave: UseDiscountCodeModalParams['onSave'];
  editingCode: UseDiscountCodeModalParams['editingCode'];
  onDelete: UseDiscountCodeModalParams['onDelete'];
  setDeleting: React.Dispatch<React.SetStateAction<boolean>>;
  setShowDeleteConfirmation: React.Dispatch<React.SetStateAction<boolean>>;
  setDeleteError: React.Dispatch<React.SetStateAction<string | null>>;
}) {
  return {
    handleBookingClick: (bookingId: string) => {
      params.onClose();
      params.router.push(`/dashboard/organisator/boekingen/${bookingId}`);
    },
    handleSubmit: (ev: React.FormEvent) =>
      submitDiscountCodeForm({
        ev,
        formData: params.formData,
        isEditing: Boolean(params.editingCode),
        setErrors: params.setErrors,
        onSave: params.onSave,
      }),
    handleDelete: () =>
      executeDiscountCodeDeletion({
        editingCode: params.editingCode,
        onDelete: params.onDelete,
        setDeleting: params.setDeleting,
        setShowDeleteConfirmation: params.setShowDeleteConfirmation,
        setDeleteError: params.setDeleteError,
      }),
    handleDeleteCancel: () => {
      params.setShowDeleteConfirmation(false);
      params.setDeleteError(null);
    },
  };
}

function useDeleteConfirmationState() {
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  return {
    showDeleteConfirmation,
    setShowDeleteConfirmation,
    deleting,
    setDeleting,
    deleteError,
    setDeleteError,
  };
}

function useDiscountCodeModal({
  editingCode,
  isOpen,
  organizationId,
  onClose,
  onSave,
  onDelete,
}: UseDiscountCodeModalParams) {
  const deleteState = useDeleteConfirmationState();
  const router = useRouter();
  const {
    bookings,
    loadingBookings,
    bookingsError,
    loadBookingsData,
    reset: resetBookings,
  } = useBookingsTab(editingCode, organizationId);
  const { formData, setFormData, errors, setErrors, activeTab, setActiveTab } =
    useDiscountCodeFormReset(editingCode, isOpen, resetBookings);

  useLoadBookingsOnTabSwitch({
    activeTab,
    editingCodeId: editingCode?.id,
    organizationId,
    loadBookingsData,
  });

  const handlers = buildDiscountCodeHandlers({
    onClose,
    router,
    formData,
    setErrors,
    onSave,
    editingCode,
    onDelete,
    setDeleting: deleteState.setDeleting,
    setShowDeleteConfirmation: deleteState.setShowDeleteConfirmation,
    setDeleteError: deleteState.setDeleteError,
  });

  return {
    formData,
    setFormData,
    errors,
    activeTab,
    setActiveTab,
    bookings,
    loadingBookings,
    bookingsError,
    ...deleteState,
    ...handlers,
  };
}

function DeleteConfirmation({
  isOpen,
  onConfirm,
  onCancel,
  isLoading,
  errorMessage,
}: {
  isOpen: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading: boolean;
  errorMessage: string | null;
}) {
  return (
    <ConfirmationModal
      isOpen={isOpen}
      title="Weet je het zeker?"
      message="Je staat op het punt deze kortingscode definitief te verwijderen. Dit kan niet ongedaan worden gemaakt."
      confirmButtonText="Verwijderen"
      cancelButtonText="Annuleren"
      onConfirm={onConfirm}
      onCancel={onCancel}
      isLoading={isLoading}
      destructive={true}
      errorMessage={errorMessage}
    />
  );
}

function DiscountCodeModalTabContent({
  modal,
  trips,
}: {
  modal: ReturnType<typeof useDiscountCodeModal>;
  trips: Trip[];
}) {
  if (modal.activeTab === 'instellingen') {
    return (
      <SettingsForm
        formData={modal.formData}
        errors={modal.errors}
        trips={trips}
        onFormDataChange={modal.setFormData}
        onSubmit={modal.handleSubmit}
      />
    );
  }
  return (
    <div className="flex flex-1 flex-col space-y-4">
      <BookingsTabContent
        loadingBookings={modal.loadingBookings}
        bookingsError={modal.bookingsError}
        bookings={modal.bookings}
        onBookingClick={modal.handleBookingClick}
      />
    </div>
  );
}

function DiscountCodeModalActions({
  modal,
  editingCode,
  onDelete,
  onClose,
  saving,
}: {
  modal: ReturnType<typeof useDiscountCodeModal>;
  editingCode: DiscountCodeModalProps['editingCode'];
  onDelete: DiscountCodeModalProps['onDelete'];
  onClose: () => void;
  saving: boolean;
}) {
  if (modal.activeTab !== 'instellingen') {
    return null;
  }
  return (
    <ModalActionButtons
      editingCode={editingCode}
      onDelete={onDelete}
      onClose={onClose}
      saving={saving}
      deleting={modal.deleting}
      onShowDeleteConfirmation={() => modal.setShowDeleteConfirmation(true)}
    />
  );
}

function buildDiscountCodeModalTitle(editingCode: DiscountCodeModalProps['editingCode']): string {
  return editingCode ? 'Kortingscode bewerken' : 'Nieuwe kortingscode toevoegen';
}

function DiscountCodeModalBody({
  modal,
  editingCode,
  onDelete,
  onClose,
  trips,
  saving,
}: {
  modal: ReturnType<typeof useDiscountCodeModal>;
  editingCode: DiscountCodeModalProps['editingCode'];
  onDelete: DiscountCodeModalProps['onDelete'];
  onClose: DiscountCodeModalProps['onClose'];
  trips: DiscountCodeModalProps['trips'];
  saving: DiscountCodeModalProps['saving'];
}) {
  return (
    <>
      {editingCode && (
        <ModalTabBar
          activeTab={modal.activeTab}
          usedCount={editingCode.used_count}
          onTabChange={modal.setActiveTab}
        />
      )}
      <div className="flex min-h-[600px] flex-col">
        <DiscountCodeModalTabContent modal={modal} trips={trips} />
      </div>
      <DiscountCodeModalActions
        modal={modal}
        editingCode={editingCode}
        onDelete={onDelete}
        onClose={onClose}
        saving={saving}
      />
      {editingCode && onDelete && (
        <DeleteConfirmation
          isOpen={modal.showDeleteConfirmation}
          onConfirm={modal.handleDelete}
          onCancel={modal.handleDeleteCancel}
          isLoading={modal.deleting}
          errorMessage={modal.deleteError}
        />
      )}
    </>
  );
}

export default function DiscountCodeModal({
  isOpen,
  onClose,
  onSave,
  onDelete,
  editingCode,
  trips,
  saving,
  organizationId,
}: DiscountCodeModalProps) {
  const modal = useDiscountCodeModal({
    editingCode,
    isOpen,
    organizationId,
    onClose,
    onSave,
    onDelete,
  });

  return (
    <StandardModal
      isOpen={isOpen}
      title={buildDiscountCodeModalTitle(editingCode)}
      onClose={onClose}
      showCloseButton={false}
      maxWidth="custom"
      customWidth="max-w-3xl"
    >
      <DiscountCodeModalBody
        modal={modal}
        editingCode={editingCode}
        onDelete={onDelete}
        onClose={onClose}
        trips={trips}
        saving={saving}
      />
    </StandardModal>
  );
}
