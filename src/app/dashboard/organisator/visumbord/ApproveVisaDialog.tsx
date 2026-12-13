'use client';

import { useState } from 'react';

import { pilgrimFullName } from '@/lib/visa/visa-board-logic';
import { formatDateNl } from '@/lib/visa/visa-dates';
import StandardModal from '@/components/modals/StandardModal';
import { usePilgrimDocuments } from '@/hooks/queries/usePilgrims';
import { usePilgrimVisas } from '@/hooks/queries/usePilgrimVisas';

import ExistingVisaOption from './ExistingVisaOption';
import NewVisaOption from './NewVisaOption';
import { useApproveVisaForm } from './use-approve-visa-form';

import type { ApproveMode, ApproveVisaForm } from './use-approve-visa-form';
import type { PilgrimDocumentOption } from './VisaDocumentPicker';
import type { SetTripPilgrimVisaStatusInput, VisaBoardRow } from '@/lib/types/visa-board';
import type { ReactNode } from 'react';

interface ApproveVisaDialogProps {
  row: VisaBoardRow;
  onSubmit: (input: SetTripPilgrimVisaStatusInput) => Promise<void>;
  onCancel: () => void;
}

function ModeRadio(props: {
  form: ApproveVisaForm;
  mode: ApproveMode;
  label: string;
  children: ReactNode;
}) {
  const { form, mode, label, children } = props;
  const isActive = form.mode === mode;
  return (
    <div className="rounded-lg border border-gray-200 p-4">
      <label className="flex items-center gap-2 text-sm font-semibold text-gray-900">
        <input
          type="radio"
          name="approve-mode"
          checked={isActive}
          onChange={() => form.setMode(mode)}
          className="accent-yellow-500"
        />
        {label}
      </label>
      {isActive && children}
    </div>
  );
}

function DialogActions(props: {
  canSubmit: boolean;
  blockedReason: string | null;
  isSubmitting: boolean;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      {props.blockedReason && (
        <p id="approve-blocked-reason" className="mr-auto text-sm text-gray-600">
          {props.blockedReason}
        </p>
      )}
      <button
        type="button"
        onClick={props.onCancel}
        className="rounded-lg border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
      >
        Annuleren
      </button>
      <button
        type="button"
        onClick={props.onSubmit}
        disabled={!props.canSubmit || props.isSubmitting}
        aria-describedby={props.blockedReason ? 'approve-blocked-reason' : undefined}
        className="rounded-lg bg-yellow-400 px-5 py-2 text-sm font-semibold text-gray-900 hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {props.isSubmitting ? 'Bezig…' : 'Goedkeuren'}
      </button>
    </div>
  );
}

function useSubmitState(onSubmit: ApproveVisaDialogProps['onSubmit'], form: ApproveVisaForm) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submit = async () => {
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit(form.buildInput());
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsSubmitting(false);
    }
  };
  return { isSubmitting, submitError, submit };
}

function ApproveVisaFormBody({ row, onSubmit, onCancel }: ApproveVisaDialogProps) {
  const visasQuery = usePilgrimVisas(row.pilgrim_id);
  const documentsQuery = usePilgrimDocuments(row.pilgrim_id);
  const form = useApproveVisaForm(row, visasQuery.data ?? []);
  const { isSubmitting, submitError, submit } = useSubmitState(onSubmit, form);
  const documents = (documentsQuery.data ?? []) as PilgrimDocumentOption[];

  if (visasQuery.isPending) {
    return <p className="text-sm text-gray-500">Visums laden…</p>;
  }
  return (
    <div className="flex flex-col gap-4 text-left">
      {form.coveringVisas.length > 0 && (
        <ModeRadio form={form} mode="existing" label="Bestaand visum koppelen">
          <ExistingVisaOption form={form} />
        </ModeRadio>
      )}
      <ModeRadio form={form} mode="new" label="Nieuw visum vastleggen">
        <NewVisaOption
          form={form}
          pilgrimId={row.pilgrim_id}
          pilgrimName={pilgrimFullName(row)}
          documents={documents}
        />
      </ModeRadio>
      {submitError && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          {submitError}
        </p>
      )}
      <DialogActions
        canSubmit={form.isValid}
        blockedReason={form.blockedReason}
        isSubmitting={isSubmitting}
        onSubmit={() => void submit()}
        onCancel={onCancel}
      />
    </div>
  );
}

/** "Visum goedkeuren": link a covering visa or record a new one, then approve. */
export default function ApproveVisaDialog(props: ApproveVisaDialogProps) {
  const { row, onCancel } = props;
  return (
    <StandardModal
      isOpen
      title="Visum goedkeuren"
      onClose={onCancel}
      showCloseButton={false}
      maxWidth="xl"
      titleAlign="left"
    >
      <p className="-mt-4 mb-6 text-sm text-gray-600" data-ph-mask>
        {pilgrimFullName(row)} · {row.trip_name} · terug op {formatDateNl(row.trip_end_date)}
      </p>
      <ApproveVisaFormBody {...props} />
    </StandardModal>
  );
}
