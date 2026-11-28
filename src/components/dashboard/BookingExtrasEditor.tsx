'use client';

import { useEffect, useState } from 'react';

import { Minus, Pencil, Plus } from 'lucide-react';

import { remainingToAssign } from '@/lib/booking-extras/extras-assignment';
import { isExtrasEditLocked } from '@/lib/booking-extras/organizer-extras-edit';
import SectionTitle from '@/components/layout/SectionTitle';
import { useBookingExtrasEditing } from '@/hooks/useBookingExtrasEditing';

import type { BookingExtrasAssignmentRow } from '@/lib/repositories/booked-extras-repository';

export interface BookingExtrasPilgrim {
  id: string;
  name: string;
}

interface BookingExtrasEditorProps {
  bookingId: string;
  tripId: string | undefined;
  tripStartDate: string | null | undefined;
  isCancelled: boolean;
  pilgrims: BookingExtrasPilgrim[];
}

export const EXTRAS_LOCKED_NOTICE =
  'De reis is gestart: de verdeling van de extra’s kan niet meer worden gewijzigd.';

interface StepperProps {
  label: string;
  value: number;
  canDecrease: boolean;
  canIncrease: boolean;
  onChange: (delta: 1 | -1) => void;
}

function Stepper({ label, value, canDecrease, canIncrease, onChange }: StepperProps) {
  const buttonClass =
    'flex h-8 w-8 items-center justify-center rounded border border-gray-300 text-gray-700 hover:bg-yellow-50 disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <div className="flex shrink-0 items-center gap-3">
      <button
        type="button"
        aria-label={`Minder: ${label}`}
        disabled={!canDecrease}
        onClick={() => onChange(-1)}
        className={buttonClass}
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="w-6 text-center font-semibold text-gray-900" aria-live="polite">
        {value}
      </span>
      <button
        type="button"
        aria-label={`Meer: ${label}`}
        disabled={!canIncrease}
        onClick={() => onChange(1)}
        className={buttonClass}
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

interface ExtraBlockProps {
  extra: BookingExtrasAssignmentRow;
  pilgrims: BookingExtrasPilgrim[];
  quantities: Record<string, number>;
  isLocked: boolean;
  onChange: (pilgrimId: string, delta: 1 | -1) => void;
}

function ExtraBlock({ extra, pilgrims, quantities, isLocked, onChange }: ExtraBlockProps) {
  const remaining = remainingToAssign(extra.booked_quantity, quantities);
  return (
    <section aria-label={extra.extra_name} data-testid={`extra-section-${extra.extra_code}`}>
      <h3 className="font-semibold break-words text-gray-900">{extra.extra_name}</h3>
      <p className="mb-2 text-sm text-gray-600" data-testid={`extra-remaining-${extra.extra_code}`}>
        Nog toe te wijzen: {remaining}
        <span className="text-gray-500"> (van {extra.booked_quantity} geboekt)</span>
      </p>
      <ul className="divide-y divide-gray-100">
        {pilgrims.map((pilgrim) => {
          const value = quantities[pilgrim.id] ?? 0;
          return (
            <li key={pilgrim.id} className="flex items-center justify-between gap-4 py-2">
              <span className="min-w-0 break-words text-gray-700">{pilgrim.name}</span>
              {isLocked ? (
                <span className="font-semibold text-gray-900">×{value}</span>
              ) : (
                <Stepper
                  label={`${extra.extra_name} voor ${pilgrim.name}`}
                  value={value}
                  canDecrease={value > 0}
                  canIncrease={remaining > 0}
                  onChange={(delta) => onChange(pilgrim.id, delta)}
                />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

interface EditorFooterProps {
  isSaving: boolean;
  hasIncompleteExtras: boolean;
  hasChanges: boolean;
  onSave: () => void;
  onCancel: () => void;
}

function EditorFooter({
  isSaving,
  hasIncompleteExtras,
  hasChanges,
  onSave,
  onCancel,
}: EditorFooterProps) {
  return (
    <div className="mt-6 flex items-center gap-4">
      <button
        type="button"
        onClick={onSave}
        disabled={isSaving || hasIncompleteExtras || !hasChanges}
        className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSaving ? 'Opslaan...' : 'Opslaan'}
      </button>
      <button
        type="button"
        onClick={onCancel}
        disabled={isSaving}
        className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Annuleren
      </button>
      {hasIncompleteExtras && (
        <span className="text-sm text-gray-600">
          Wijs alle geboekte stuks toe voordat u opslaat.
        </span>
      )}
    </div>
  );
}

interface EditorMessagesProps {
  errorMessage: string | null;
  savedMessage: string | null;
}

function EditorMessages({ errorMessage, savedMessage }: EditorMessagesProps) {
  return (
    <>
      {errorMessage && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {errorMessage}
        </p>
      )}
      {savedMessage && (
        <p role="status" className="mt-3 text-sm text-green-700">
          {savedMessage}
        </p>
      )}
    </>
  );
}

function describeAssignedPilgrims(
  extra: BookingExtrasAssignmentRow,
  pilgrims: BookingExtrasPilgrim[],
): string {
  return extra.assignments
    .filter((entry) => entry.quantity > 0)
    .map((entry) => {
      const name = pilgrims.find((pilgrim) => pilgrim.id === entry.booking_pilgrim_id)?.name;
      return entry.quantity > 1 ? `${name ?? 'Onbekend'} ×${entry.quantity}` : (name ?? 'Onbekend');
    })
    .join(', ');
}

interface ExtrasSummaryProps {
  extras: BookingExtrasAssignmentRow[];
  pilgrims: BookingExtrasPilgrim[];
}

function ExtrasSummary({ extras, pilgrims }: ExtrasSummaryProps) {
  return (
    <ul className="space-y-2 text-gray-700" data-testid="extras-summary">
      {extras.map((extra) => {
        const assigned = extra.assignments.reduce((total, entry) => total + entry.quantity, 0);
        const unassigned = extra.booked_quantity - assigned;
        return (
          <li key={extra.extra_code} data-testid={`extra-summary-${extra.extra_code}`}>
            <span className="font-semibold text-gray-900">
              {extra.extra_name} ({assigned}/{extra.booked_quantity})
            </span>
            {assigned > 0 && `: ${describeAssignedPilgrims(extra, pilgrims)}`}
            {unassigned > 0 && (
              <span className="ml-2 text-amber-700">{unassigned} nog toe te wijzen</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const UNSAVED_CHANGES_MESSAGE = 'U heeft niet-opgeslagen wijzigingen.';

function useWarnOnUnsavedChanges(hasUnsavedChanges: boolean) {
  useEffect(() => {
    if (!hasUnsavedChanges) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = UNSAVED_CHANGES_MESSAGE;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsavedChanges]);
}

function LockedNotice() {
  return (
    <p className="mb-4 rounded bg-gray-50 p-3 text-sm text-gray-700" role="status">
      {EXTRAS_LOCKED_NOTICE}
    </p>
  );
}

interface ExtrasHeaderProps {
  canEdit: boolean;
  onEdit: () => void;
}

function ExtrasHeader({ canEdit, onEdit }: ExtrasHeaderProps) {
  return (
    <div className="mb-4 flex items-center gap-2 [&>h2]:mb-0">
      <SectionTitle title="Extra’s per pelgrim" />
      {canEdit && (
        <button
          type="button"
          aria-label="Extra’s per pelgrim bewerken"
          onClick={onEdit}
          className="rounded p-1 text-gray-600 hover:bg-yellow-50"
        >
          <Pencil className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

interface ExtrasEditFormProps {
  editing: ReturnType<typeof useBookingExtrasEditing>;
  pilgrims: BookingExtrasPilgrim[];
  onSave: () => void;
  onCancel: () => void;
}

function ExtrasEditForm({ editing, pilgrims, onSave, onCancel }: ExtrasEditFormProps) {
  return (
    <>
      <div className="space-y-6">
        {editing.extras.map((extra) => (
          <ExtraBlock
            key={extra.extra_code}
            extra={extra}
            pilgrims={pilgrims}
            quantities={editing.quantities[extra.extra_code] ?? {}}
            isLocked={false}
            onChange={(pilgrimId, delta) => editing.change(extra.extra_code, pilgrimId, delta)}
          />
        ))}
      </div>
      <EditorFooter
        isSaving={editing.isSaving}
        hasIncompleteExtras={editing.hasIncompleteExtras}
        hasChanges={editing.hasChanges}
        onSave={onSave}
        onCancel={onCancel}
      />
    </>
  );
}

/** Organiser editor for who gets which booked extra; read-only from the trip's start date. */
export default function BookingExtrasEditor({
  bookingId,
  tripId,
  tripStartDate,
  isCancelled,
  pilgrims,
}: BookingExtrasEditorProps) {
  const editing = useBookingExtrasEditing(bookingId, tripId);
  const isLocked = isCancelled || isExtrasEditLocked(tripStartDate);
  const [isEditing, setIsEditing] = useState(false);
  useWarnOnUnsavedChanges(isEditing && editing.hasChanges);

  const handleSave = async () => {
    if (await editing.save()) {
      setIsEditing(false);
    }
  };
  const handleCancel = () => {
    editing.reset();
    setIsEditing(false);
  };

  if (editing.extras.length === 0) {
    return null;
  }

  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-sm" data-testid="booking-extras-editor">
      <ExtrasHeader canEdit={!isLocked && !isEditing} onEdit={() => setIsEditing(true)} />
      {isLocked && <LockedNotice />}
      {isEditing && !isLocked ? (
        <ExtrasEditForm
          editing={editing}
          pilgrims={pilgrims}
          onSave={handleSave}
          onCancel={handleCancel}
        />
      ) : (
        <ExtrasSummary extras={editing.extras} pilgrims={pilgrims} />
      )}
      <EditorMessages errorMessage={editing.errorMessage} savedMessage={editing.savedMessage} />
    </div>
  );
}
