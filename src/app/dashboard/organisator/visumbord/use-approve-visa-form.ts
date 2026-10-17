'use client';

import { useMemo, useState } from 'react';

import { formatDateNl } from '@/lib/visa/visa-dates';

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

function useNewVisaFields() {
  const [expiryDate, setExpiryDate] = useState('');
  const [visaNumber, setVisaNumber] = useState('');
  const [documentChoice, setDocumentChoice] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  return {
    expiryDate,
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
    newExpiryDate: fields.expiryDate,
    newVisaNumber: fields.visaNumber.trim() || null,
    newDocumentId: isRealDocument ? fields.documentChoice : null,
  };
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
  const isValid =
    mode === 'existing'
      ? Boolean(selectedVisaId) && isChecked
      : Boolean(newVisa.expiryDate) && !dateError && !newVisa.isUploading;

  const buildInput = (): SetTripPilgrimVisaStatusInput => ({
    tripPilgrimId: row.trip_pilgrim_id,
    status: 'approved',
    expectedStatus: row.visa_status,
    ...(mode === 'existing' ? { visaId: selectedVisaId } : buildNewVisaInput(newVisa)),
  });

  return {
    ...{ coveringVisas, mode, setMode, selectedVisaId, setSelectedVisaId },
    ...{ isChecked, setIsChecked, newVisa, dateError, isValid, buildInput },
  };
}

export type ApproveVisaForm = ReturnType<typeof useApproveVisaForm>;
