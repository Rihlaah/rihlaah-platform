'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';

import { Minus, Plus } from 'lucide-react';

import { canAssignMore, remainingToAssign } from '@/lib/booking-extras/extras-assignment';
import { translateExtrasMessage } from '@/lib/booking-extras/extras-messages';
import {
  buildExtrasSummaryRows,
  type ExtrasSummaryRow,
} from '@/lib/booking-extras/extras-summary-rows';
import { isExtrasEditLocked } from '@/lib/booking-extras/organizer-extras-edit';
import { isUpgradeExtra } from '@/lib/booking-settings/booking-categories';
import {
  RoomlessUpgradeNote,
  UpgradeChangeViaAmendmentNote,
  type UpgradePilgrim,
} from '@/components/dashboard/BookingUpgradeNotices';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import SectionTitle from '@/components/layout/SectionTitle';
import EditButton from '@/components/ui/EditButton';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useBookingExtrasEditing } from '@/hooks/useBookingExtrasEditing';

import type { Translate } from '@/lib/i18n/translate';
import type { BookingExtrasAssignmentRow } from '@/lib/repositories/booked-extras-repository';

export type BookingExtrasPilgrim = UpgradePilgrim;

interface BookingExtrasEditorProps {
  bookingId: string;
  tripId: string | undefined;
  tripStartDate: string | null | undefined;
  isCancelled: boolean;
  pilgrims: BookingExtrasPilgrim[];
  /** Card #795: `bookings.extras_selection`, which records the maximum per person. */
  extrasSelection?: unknown;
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
  const translate = useTranslations('pilgrims.bookingExtras');
  const buttonClass =
    'flex h-8 w-8 items-center justify-center rounded border border-gray-300 text-gray-700 hover:bg-yellow-50 disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <div className="flex shrink-0 items-center gap-3">
      <button
        type="button"
        aria-label={translate('less', { label })}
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
        aria-label={translate('more', { label })}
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

function ExtraBlockHeading({ name }: { name: string }) {
  return (
    <h3 className="font-semibold break-words text-gray-900">
      <bdi>{name}</bdi>
    </h3>
  );
}

/** Card #812: a hotel upgrade is for the whole booking; change it with "Boeking wijzigen". */
function UpgradeBlock({ extra }: { extra: BookingExtrasAssignmentRow }) {
  return (
    <section aria-label={extra.extra_name} data-testid={`extra-section-${extra.extra_code}`}>
      <ExtraBlockHeading name={extra.extra_name} />
      <UpgradeChangeViaAmendmentNote />
    </section>
  );
}

function ExtraBlock({ extra, pilgrims, quantities, isLocked, onChange }: ExtraBlockProps) {
  const translate = useTranslations('pilgrims.bookingExtras');
  const remaining = remainingToAssign(extra.booked_quantity, quantities);
  if (isUpgradeExtra(extra)) {
    return <UpgradeBlock extra={extra} />;
  }
  return (
    <section aria-label={extra.extra_name} data-testid={`extra-section-${extra.extra_code}`}>
      <ExtraBlockHeading name={extra.extra_name} />
      <p className="mb-2 text-sm text-gray-600" data-testid={`extra-remaining-${extra.extra_code}`}>
        {translate('remaining', { count: remaining })}
        <span className="text-gray-500">
          {translate('ofBooked', { count: extra.booked_quantity })}
        </span>
      </p>
      <ul className="divide-y divide-gray-100">
        {pilgrims.map((pilgrim) => {
          const value = quantities[pilgrim.id] ?? 0;
          return (
            <li key={pilgrim.id} className="flex items-center justify-between gap-4 py-2">
              <span className="min-w-0 break-words text-gray-700">
                <bdi data-ph-mask>{pilgrim.name}</bdi>
              </span>
              {isLocked ? (
                <span className="font-semibold text-gray-900">×{value}</span>
              ) : (
                <Stepper
                  label={translate('stepperLabel', {
                    extra: extra.extra_name,
                    pilgrim: pilgrim.name,
                  })}
                  value={value}
                  canDecrease={value > 0}
                  canIncrease={remaining > 0 && canAssignMore(extra, value)}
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
  const translate = useTranslations('pilgrims.bookingExtras');
  return (
    <div className="mt-6 flex items-center gap-4">
      <button
        type="button"
        onClick={onSave}
        disabled={isSaving || hasIncompleteExtras || !hasChanges}
        className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSaving ? translate('saving') : translate('save')}
      </button>
      <button
        type="button"
        onClick={onCancel}
        disabled={isSaving}
        className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {translate('cancel')}
      </button>
      {hasIncompleteExtras && (
        <span className="text-sm text-gray-600">{translate('incomplete')}</span>
      )}
    </div>
  );
}

interface EditorMessagesProps {
  errorMessage: string | null;
  savedMessage: string | null;
}

function EditorMessages({ errorMessage, savedMessage }: EditorMessagesProps) {
  const translate = useTranslations('pilgrims.bookingExtras');
  return (
    <>
      {errorMessage && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {translateExtrasMessage(errorMessage, translate)}
        </p>
      )}
      {savedMessage && (
        <p role="status" className="mt-3 text-sm text-green-700">
          {translateExtrasMessage(savedMessage, translate)}
        </p>
      )}
    </>
  );
}

function summaryColumns(translate: Translate): Column<ExtrasSummaryRow>[] {
  return [
    {
      header: translate('columns.extra'),
      accessor: 'extraName',
      className: 'min-w-40 text-start whitespace-normal',
    },
    { header: translate('columns.quantity'), render: (row) => <span>{row.quantity}</span> },
    {
      header: translate('columns.pilgrim'),
      className: 'text-start',
      render: (row) => (
        <span className={row.isUnassigned ? 'font-medium text-amber-700' : undefined}>
          {row.isUnassigned ? translate('unassigned') : row.pilgrimName}
        </span>
      ),
    },
  ];
}

interface ExtrasSummaryProps {
  extras: BookingExtrasAssignmentRow[];
  pilgrims: BookingExtrasPilgrim[];
}

function ExtrasSummary({ extras, pilgrims }: ExtrasSummaryProps) {
  const translate = useTranslations('pilgrims.bookingExtras');
  const unknownPilgrim = useTranslations('pilgrims.feedback')('unknownPilgrim');
  const locale = useAppLocale();
  return (
    <div data-testid="extras-summary">
      <DashboardTable
        maskRows
        columns={summaryColumns(translate)}
        data={buildExtrasSummaryRows(extras, pilgrims, { unknownPilgrim, locale })}
        getRowId={(row) => row.key}
        showActionColumn={false}
        scrollRegionLabel={translate('title')}
      />
    </div>
  );
}

// Browsers ignore the text of the unload prompt and show their own.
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
  const translate = useTranslations('pilgrims.bookingExtras');
  return (
    <p className="mb-4 rounded bg-gray-50 p-3 text-sm text-gray-700" role="status">
      {translate('lockedNotice')}
    </p>
  );
}

interface ExtrasHeaderProps {
  canEdit: boolean;
  onEdit: () => void;
}

function ExtrasHeader({ canEdit, onEdit }: ExtrasHeaderProps) {
  const translate = useTranslations('pilgrims.bookingExtras');
  return (
    <div className="mb-4 flex items-center gap-2 [&>h2]:mb-0">
      <SectionTitle title={translate('title')} className="mb-0" />
      {canEdit && <EditButton onClick={onEdit} />}
    </div>
  );
}

interface ExtrasEditFormProps {
  tripId: string | undefined;
  editing: ReturnType<typeof useBookingExtrasEditing>;
  pilgrims: BookingExtrasPilgrim[];
  onSave: () => void;
  onCancel: () => void;
}

function ExtrasEditForm({ tripId, editing, pilgrims, onSave, onCancel }: ExtrasEditFormProps) {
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
        <RoomlessUpgradeNote
          tripId={tripId}
          extras={editing.extras}
          pilgrims={pilgrims}
          quantities={editing.quantities}
        />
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

/** Card #812: outside edit mode, a booking with a hotel upgrade says it is for the whole booking. */
function UpgradeNoteWhenViewing({
  extras,
  isEditing,
}: {
  extras: BookingExtrasAssignmentRow[];
  isEditing: boolean;
}) {
  if (isEditing || !extras.some(isUpgradeExtra)) {
    return null;
  }
  return <UpgradeChangeViaAmendmentNote />;
}

/** Organiser editor for who gets which booked extra; read-only from the trip's start date. */
export default function BookingExtrasEditor({
  bookingId,
  tripId,
  tripStartDate,
  isCancelled,
  pilgrims,
  extrasSelection,
}: BookingExtrasEditorProps) {
  const editing = useBookingExtrasEditing(bookingId, tripId, extrasSelection);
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
  const hasAssignable = editing.extras.some((extra) => !isUpgradeExtra(extra));

  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-sm" data-testid="booking-extras-editor">
      <ExtrasHeader
        canEdit={!isLocked && !isEditing && hasAssignable}
        onEdit={() => setIsEditing(true)}
      />
      {isLocked && <LockedNotice />}
      {isEditing && !isLocked ? (
        <ExtrasEditForm
          tripId={tripId}
          editing={editing}
          pilgrims={pilgrims}
          onSave={handleSave}
          onCancel={handleCancel}
        />
      ) : (
        <ExtrasSummary extras={editing.extras} pilgrims={pilgrims} />
      )}
      <UpgradeNoteWhenViewing extras={editing.extras} isEditing={isEditing} />
      <EditorMessages errorMessage={editing.errorMessage} savedMessage={editing.savedMessage} />
    </div>
  );
}
