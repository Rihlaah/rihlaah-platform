'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import { getBookingsByDiscountCode } from '@/lib/actions/organizer/discount-codes';
import ConfirmationModal from '@/components/ui/ConfirmationModal';
import StandardModal from '@/components/ui/StandardModal';

import type { BookingWithMainBooker } from '@/lib/actions/organizer/discount-codes';
import type { DiscountCodeFormData, DiscountCodeWithTrips, Trip } from '@/lib/types';

interface DiscountCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: DiscountCodeFormData) => Promise<void>;
  onDelete?: (codeId: string) => Promise<void>;
  editingCode: DiscountCodeWithTrips | null;
  trips: Trip[];
  saving: boolean;
  organisatieId?: string;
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
    trip_ids: code.trips?.map((t) => t.id) || [],
  };
}

function formatDateForInput(dateString?: string | null): string {
  if (!dateString) {
    return '';
  }
  return new Date(dateString).toISOString().split('T')[0];
}

function validateFormData(formData: DiscountCodeFormData): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!formData.code.trim()) {
    errors.code = 'Code is verplicht';
  }
  if (formData.value <= 0) {
    errors.value = 'Waarde moet groter zijn dan 0';
  }
  if (formData.discount_type === 'percentage' && formData.value > 100) {
    errors.value = 'Percentage mag niet hoger zijn dan 100%';
  }
  if (!formData.applies_to_all_trips && (!formData.trip_ids || formData.trip_ids.length === 0)) {
    errors.trip_ids = 'Selecteer minimaal één reis';
  }
  if (formData.starts_at && formData.expires_at) {
    if (new Date(formData.expires_at) < new Date(formData.starts_at)) {
      errors.expires_at = 'Einddatum moet na startdatum liggen';
    }
  }

  return errors;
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
                {new Intl.NumberFormat('nl-NL', {
                  style: 'currency',
                  currency: 'EUR',
                }).format(booking.total_amount)}
              </td>
              <td className="py-4 pr-6 pl-2 text-center text-base whitespace-nowrap text-gray-900">
                <img
                  src="/icons/Arrow_icon.png"
                  alt="Navigeer"
                  className="ml-auto h-[40px] w-[40px]"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SettingsForm({
  formData,
  errors,
  trips,
  onFormDataChange,
  onSubmit,
}: {
  formData: DiscountCodeFormData;
  errors: Record<string, string>;
  trips: Trip[];
  onFormDataChange: (data: DiscountCodeFormData) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  const handleCodeChange = (value: string) => {
    const noSpacesValue = value.replace(/\s/g, '');
    onFormDataChange({ ...formData, code: noSpacesValue.toUpperCase() });
  };

  return (
    <form id="discount-code-form" onSubmit={onSubmit} className="flex-1 space-y-6">
      {/* Code */}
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

      {/* Trip Selection */}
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
                  {trip.reisnaam} ({new Date(trip.startdatum).toLocaleDateString('nl-NL')})
                </option>
              ))}
            </select>
            {errors.trip_ids && <p className="mt-1 text-sm text-red-600">{errors.trip_ids}</p>}
            <p className="mt-1 text-sm text-gray-500">
              Houd Ctrl (Cmd op Mac) ingedrukt om meerdere reizen te selecteren
            </p>
          </div>
        )}
      </div>

      {/* Discount Details */}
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
        {/* Validity Period */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-2 block text-base font-medium text-gray-700">Startdatum</label>
            <input
              type="date"
              value={formatDateForInput(formData.starts_at ?? null)}
              onChange={(e) => onFormDataChange({ ...formData, starts_at: e.target.value || null })}
              className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            />
          </div>
          <div>
            <label className="mb-2 block text-base font-medium text-gray-700">Einddatum</label>
            <input
              type="date"
              value={formatDateForInput(formData.expires_at ?? null)}
              onChange={(e) =>
                onFormDataChange({ ...formData, expires_at: e.target.value || null })
              }
              className={`w-full rounded-lg border px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 ${
                errors.expires_at ? 'border-red-500' : 'border-gray-300'
              }`}
            />
            {errors.expires_at && <p className="mt-1 text-sm text-red-600">{errors.expires_at}</p>}
          </div>
        </div>

        <div>
          <label className="mb-2 block text-base font-medium text-gray-700">
            Scope <span className="text-red-500">*</span>
          </label>
          <select
            value={formData.discount_scope}
            onChange={(e) =>
              onFormDataChange({
                ...formData,
                discount_scope: e.target.value as 'total' | 'per_pax',
              })
            }
            className="h-[42px] w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
          >
            <option value="total">Totaalbedrag boeking</option>
            <option value="per_pax">Per Persoon</option>
          </select>
        </div>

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
            onChange={(e) =>
              onFormDataChange({ ...formData, value: parseFloat(e.target.value) || 0 })
            }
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
      </div>

      {/* Limits */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="mb-2 block text-base font-medium text-gray-700">
            Min. besteding (€)
          </label>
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

      {/* Validity Period */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="mb-2 block text-base font-medium text-gray-700">Startdatum</label>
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

      {/* Active Status Toggle */}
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
          Als dit uit staat, kan de code niet gebruikt worden, ongeacht de datum. Gedeactiveerde
          codes kunnen dezelfde naam hebben als andere gedeactiveerde codes.
        </p>
      </div>
    </form>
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
  organisatieId,
}: DiscountCodeModalProps) {
  const [formData, setFormData] = useState<DiscountCodeFormData>(EMPTY_FORM_DATA);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [activeTab, setActiveTab] = useState<'instellingen' | 'boekingen'>('instellingen');
  const [bookings, setBookings] = useState<BookingWithMainBooker[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [bookingsError, setBookingsError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    setFormData(editingCode ? buildFormDataFromCode(editingCode) : EMPTY_FORM_DATA);
    setErrors({});
    setActiveTab('instellingen');
    setBookings([]);
    setBookingsError(null);
  }, [editingCode, isOpen]);

  useEffect(() => {
    if (activeTab === 'boekingen' && editingCode?.id && organisatieId) {
      loadBookingsData();
    }
  }, [activeTab, editingCode?.id, organisatieId]);

  const loadBookingsData = async () => {
    if (!editingCode?.id || !organisatieId) {
      return;
    }

    try {
      setLoadingBookings(true);
      setBookingsError(null);
      const result = await getBookingsByDiscountCode(editingCode.id, organisatieId);

      if (!result.success) {
        throw new Error(result.error || 'Fout bij ophalen van boekingen');
      }

      setBookings(result.data || []);
    } catch (error: unknown) {
      console.error('Error loading bookings:', error);
      const message = error instanceof Error ? error.message : 'Er is een fout opgetreden';
      setBookingsError(message);
    } finally {
      setLoadingBookings(false);
    }
  };

  const handleBookingClick = (bookingId: string) => {
    onClose();
    router.push(`/dashboard/organisator/boekingen/${bookingId}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors = validateFormData(formData);

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setErrors({});
    await onSave(formData);
  };

  const handleDelete = async () => {
    if (!editingCode?.id || !onDelete) {
      return;
    }
    try {
      setDeleting(true);
      await onDelete(editingCode.id);
      setShowDeleteConfirmation(false);
    } catch {
      // Error is handled in parent component
    } finally {
      setDeleting(false);
    }
  };

  return (
    <StandardModal
      isOpen={isOpen}
      title={editingCode ? 'Kortingscode bewerken' : 'Nieuwe kortingscode toevoegen'}
      onClose={onClose}
      showCloseButton={false}
      maxWidth="custom"
      customWidth="max-w-3xl"
    >
      {/* Tabs */}
      {editingCode && (
        <div className="mt-6 mb-6 border-b border-gray-200">
          <nav className="flex w-full">
            <button
              type="button"
              onClick={() => setActiveTab('instellingen')}
              className={`flex-1 px-4 py-2 text-lg font-medium ${
                activeTab === 'instellingen'
                  ? 'border-b-2 border-[#b38944] text-gray-900'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Instellingen
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('boekingen')}
              className={`flex-1 px-4 py-2 text-lg font-medium ${
                activeTab === 'boekingen'
                  ? 'border-b-2 border-[#b38944] text-gray-900'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Boekingen ({editingCode.used_count})
            </button>
          </nav>
        </div>
      )}

      <div className="flex min-h-[600px] flex-col">
        {activeTab === 'instellingen' ? (
          <SettingsForm
            formData={formData}
            errors={errors}
            trips={trips}
            onFormDataChange={setFormData}
            onSubmit={handleSubmit}
          />
        ) : (
          <div className="flex flex-1 flex-col space-y-4">
            <BookingsTabContent
              loadingBookings={loadingBookings}
              bookingsError={bookingsError}
              bookings={bookings}
              onBookingClick={handleBookingClick}
            />
          </div>
        )}
      </div>

      {/* Action Buttons */}
      {activeTab === 'instellingen' && (
        <div className="mt-4 flex items-center justify-between border-t border-gray-200 pt-4">
          <div>
            {editingCode && onDelete && (
              <button
                type="button"
                onClick={() => setShowDeleteConfirmation(true)}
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
              {saving ? 'Opslaan...' : editingCode ? 'Bijwerken' : 'Aanmaken'}
            </button>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {editingCode && onDelete && (
        <ConfirmationModal
          isOpen={showDeleteConfirmation}
          title="Weet je het zeker?"
          message="Je staat op het punt deze kortingscode definitief te verwijderen. Dit kan niet ongedaan worden gemaakt."
          confirmButtonText="Verwijderen"
          cancelButtonText="Annuleren"
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteConfirmation(false)}
          isLoading={deleting}
          destructive={true}
        />
      )}
    </StandardModal>
  );
}
