'use client';

import { useMemo, useState } from 'react';

import { formatDateNl, getDefaultVisaExpiryDate } from '@/lib/visa/visa-dates';

import type {
  PilgrimVisa,
  SetTripPilgrimVisaStatusInput,
  VisaBoardRow,
} from '@/lib/types/visa-board';

export type ApproveMode = 'existing' | 'new';

/** `<select>` value that switches the document picker to a file upload. */
export const UPLOAD_NEW_DOCUMENT = '__upload__';

/** Visas that are still valid after the return date (strictly later). */
export function getCoveringVisas(visas: PilgrimVisa[], tripEndDate: string): PilgrimVisa[] {
  return visas.filter((visa) => visa.expiry_date > tripEndDate);
}

function pickDefaultVisaId(covering: PilgrimVisa[], candidateId: string | null): string | null {
  return covering.find((visa) => visa.id === candidateId)?.id ?? covering[0]?.id ?? null;
}

export function getExpiryDateError(expiryDate: string, tripEndDate: string): string | null {
  if (!expiryDate || expiryDate > tripEndDate) {
    return null;
  }
  return `Het visum moet geldig zijn tot na de terugreis op ${formatDateNl(tripEndDate)}`;
}

/**
 * The expiry date is prefilled with today + 1 year (Amsterdam) as of opening the dialog.
 * Until the organizer edits it, no date is sent so the backend applies the same default on
 * the day of approval (also correct when the dialog stays open across midnight).
 */
function useNewVisaFields() {
  const [prefilledExpiryDate] = useState(() => getDefaultVisaExpiryDate());
  const [editedExpiryDate, setExpiryDate] = useState<string | null>(null);
  const expiryDate = editedExpiryDate ?? prefilledExpiryDate;
  const [visaNumber, setVisaNumber] = useState('');
  const [documentChoice, setDocumentChoice] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  return {
    expiryDate,
    editedExpiryDate,
    setExpiryDate,
    visaNumber,
    setVisaNumber,
    documentChoice,
    setDocumentChoice,
    isUploading,
    setIsUploading,
  };
}

export type NewVisaFields = ReturnType<typeof useNewVisaFields>;

function buildNewVisaInput(fields: NewVisaFields) {
  const isRealDocument = fields.documentChoice && fields.documentChoice !== UPLOAD_NEW_DOCUMENT;
  return {
    newExpiryDate: fields.editedExpiryDate || null,
    newVisaNumber: fields.visaNumber.trim() || null,
    newDocumentId: isRealDocument ? fields.documentChoice : null,
  };
}

interface ApproveBlockers {
  mode: ApproveMode;
  hasVisaSelected: boolean;
  isChecked: boolean;
  dateError: string | null;
  isUploading: boolean;
}

/** Why "Goedkeuren" is disabled, or null when the form can be submitted. */
export function getApproveBlockedReason(blockers: ApproveBlockers): string | null {
  if (blockers.mode === 'existing') {
    if (!blockers.hasVisaSelected) {
      return 'Kies eerst een bestaand visum om te koppelen.';
    }
    return blockers.isChecked ? null : 'Bevestig eerst dat je het visum hebt gecontroleerd.';
  }
  if (blockers.isUploading) {
    return 'Wacht tot het visumdocument is geüpload.';
  }
  return blockers.dateError ? 'Kies een vervaldatum na de terugreis.' : null;
}

/** Form state of the approve dialog; defaults follow the pilgrim's covering visas. */
export function useApproveVisaForm(row: VisaBoardRow, visas: PilgrimVisa[]) {
  const coveringVisas = useMemo(
    () => getCoveringVisas(visas, row.trip_end_date),
    [visas, row.trip_end_date],
  );
  const [modeChoice, setMode] = useState<ApproveMode | null>(null);
  const [visaChoice, setSelectedVisaId] = useState<string | null>(null);
  const [isChecked, setIsChecked] = useState(false);
  const newVisa = useNewVisaFields();

  const mode: ApproveMode = modeChoice ?? (coveringVisas.length > 0 ? 'existing' : 'new');
  const selectedVisaId = visaChoice ?? pickDefaultVisaId(coveringVisas, row.candidate_visa_id);
  const dateError = getExpiryDateError(newVisa.expiryDate, row.trip_end_date);
  const blockedReason = getApproveBlockedReason({
    mode,
    hasVisaSelected: Boolean(selectedVisaId),
    isChecked,
    dateError,
    isUploading: newVisa.isUploading,
  });
  const isValid = blockedReason === null;

  const buildInput = (): SetTripPilgrimVisaStatusInput => ({
    tripPilgrimId: row.trip_pilgrim_id,
    status: 'approved',
    expectedStatus: row.visa_status,
    ...(mode === 'existing' ? { visaId: selectedVisaId } : buildNewVisaInput(newVisa)),
  });

  return {
    ...{ coveringVisas, mode, setMode, selectedVisaId, setSelectedVisaId },
    ...{ isChecked, setIsChecked, newVisa, dateError, isValid, blockedReason, buildInput },
  };
}

export type ApproveVisaForm = ReturnType<typeof useApproveVisaForm>;
