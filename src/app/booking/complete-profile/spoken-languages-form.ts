import { toast } from 'sonner';

import { isAskedForLanguages } from '@/lib/spoken-languages';

import type { BookingPilgrim, PilgrimFormData } from './CompleteProfilePilgrimCard';
import type { Translate } from '@/lib/i18n/translate';

type FormDataById = Record<string, PilgrimFormData>;
type BookedPerson = Pick<BookingPilgrim, 'id' | 'person_type_category'>;

const REQUIRED_REFUSAL = 'SPOKEN_LANGUAGE_REQUIRED';
const INVALID_REFUSAL = 'SPOKEN_LANGUAGE_INVALID';
const NOT_OFFERED_REFUSAL = 'SPOKEN_LANGUAGE_NOT_OFFERED';

/** The list a draft stored on the booking person; NULL (not asked) starts empty. */
export function initialSpokenLanguages(pilgrim: { spoken_languages?: string[] | null }): string[] {
  return Array.isArray(pilgrim.spoken_languages) ? pilgrim.spoken_languages : [];
}

/** The per-person field of the completion and draft payloads. */
export function spokenLanguagesPayload(
  pilgrim: Pick<BookedPerson, 'person_type_category'>,
  data: Pick<PilgrimFormData, 'spokenLanguages'>,
) {
  return { spoken_languages: isAskedForLanguages(pilgrim) ? (data.spokenLanguages ?? []) : [] };
}

export function pilgrimsMissingSpokenLanguages(
  pilgrims: BookedPerson[],
  formData: FormDataById,
): string[] {
  return pilgrims
    .filter(isAskedForLanguages)
    .filter(({ id }) => (formData[id]?.spokenLanguages ?? []).length === 0)
    .map(({ id }) => id);
}

function withError(formData: FormDataById, pilgrimIds: string[], message: string): FormDataById {
  const next = { ...formData };
  for (const pilgrimId of pilgrimIds) {
    if (next[pilgrimId]) {
      next[pilgrimId] = { ...next[pilgrimId], spokenLanguagesError: message };
    }
  }
  return next;
}

export function markMissingSpokenLanguages(
  formData: FormDataById,
  pilgrimIds: string[],
  message: string,
): FormDataById {
  return withError(formData, pilgrimIds, message);
}

export interface SpokenLanguageRefusal {
  code?: string;
  error?: string;
  booking_pilgrim_ids?: string[];
  language?: string | null;
}

function refusedPilgrimIds(formData: FormDataById, refusal: SpokenLanguageRefusal): string[] {
  const named = refusal.booking_pilgrim_ids ?? [];
  if (named.length > 0) {
    return named;
  }
  if (refusal.code === NOT_OFFERED_REFUSAL && refusal.language) {
    const withLanguage = Object.entries(formData)
      .filter(([, person]) => (person.spokenLanguages ?? []).includes(refusal.language as string))
      .map(([pilgrimId]) => pilgrimId);
    if (withLanguage.length > 0) {
      return withLanguage;
    }
  }
  return Object.keys(formData);
}

/** Puts a server refusal on the card(s) it is about; null when it is not ours. */
export function applySpokenLanguageRefusal(
  formData: FormDataById,
  refusal: SpokenLanguageRefusal,
  fallbackMessage: string,
) {
  const ours = [REQUIRED_REFUSAL, INVALID_REFUSAL, NOT_OFFERED_REFUSAL];
  if (!refusal.code || !ours.includes(refusal.code)) {
    return null;
  }
  const pilgrimIds = refusedPilgrimIds(formData, refusal);
  const message = refusal.error ?? fallbackMessage;
  return { pilgrimIds, formData: withError(formData, pilgrimIds, message) };
}

interface ReportDeps {
  /** `request.texts.translate` reads `public.completeProfile`. */
  request: { texts: { translate: Translate } };
  formData: FormDataById;
  setFormData: (updater: (prev: FormDataById) => FormDataById) => void;
  expandPilgrims: (pilgrimIds: string[]) => void;
}

const TOAST_DURATION_MS = 8000;

/** Client check before submit: opens the cards that still miss a language. */
export function reportMissingSpokenLanguages(deps: ReportDeps, pilgrimIds: string[]): void {
  const { translate } = deps.request.texts;
  deps.setFormData((prev) =>
    markMissingSpokenLanguages(prev, pilgrimIds, translate('spokenLanguages.required')),
  );
  deps.expandPilgrims(pilgrimIds);
  toast.error(translate('spokenLanguages.missingToast'), { duration: TOAST_DURATION_MS });
}

/** Server refusal after submit; returns true when it was a spoken-language one. */
export function reportSpokenLanguageRefusal(
  deps: ReportDeps,
  refusal: SpokenLanguageRefusal,
): boolean {
  const fallbackMessage = deps.request.texts.translate('spokenLanguages.required');
  const applied = applySpokenLanguageRefusal(deps.formData, refusal, fallbackMessage);
  if (!applied) {
    return false;
  }
  deps.setFormData(() => applied.formData);
  deps.expandPilgrims(applied.pilgrimIds);
  toast.error(refusal.error ?? fallbackMessage, {
    duration: TOAST_DURATION_MS,
  });
  return true;
}
