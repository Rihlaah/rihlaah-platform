'use client';

// The state of the registration form in the hero card: typed answers (kept on this device until they
// are sent), errors, the open part and the photos that were uploaded.

import { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';

import { clearDevicePhotos, saveDevicePhoto } from '@/lib/hajj-photo/device-photo-store';
import {
  unsentPhotosOf,
  withoutPhotoFailed,
  withPhotoFailed,
} from '@/lib/hajj-photo/unsent-photos';
import {
  CHECKED_FIELDS,
  checkFields,
  EMPTY_FORM,
  type HajjFieldKey,
  type HajjFormErrors,
  type HajjFormPart,
  type HajjFormValues,
  parseStoredValues,
  partOf,
  PATH_FIELD,
  toFormErrors,
  toPayload,
  withWhoDefault,
} from '@/lib/services/hajj-demo-travel/hajj-form-values';
import { hajjPotentialStorageKey } from '@/lib/services/hajj-potential-capture/potential-token-store';

import { usePhotoBlock } from './hajj-photo/usePhotoBlock';
import { useUnsavedPhotos } from './hajj-photo/useUnsavedPhotos';
import { scrollToElement } from './useHajjGuide';
import { useHajjPotentialSender } from './useHajjPotentialSender';

import type { PhotoToolStep } from './hajj-photo/useNusukPhotoFlow';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { DeviceRegistration } from '@/lib/services/hajj/guide-state';
import type {
  HajjFailure,
  HajjPageData,
  HajjTransport,
} from '@/lib/services/hajj-demo-travel/hajj-page-types';

const PHOTOS_EXPIRED =
  'Uw ingevulde gegevens staan nog klaar, maar uw foto’s waren verlopen. Voeg ze opnieuw toe.';
const NO_PHOTOS = { photo_path: null, passport_path: null };
const ALL_FIELDS = Object.keys(EMPTY_FORM) as HajjFieldKey[];
const PHOTO_FIELDS: HajjFieldKey[] = ['photo_path', 'passport_path'];

export interface SentRegistration {
  /** The traveller, when somebody else sent the registration. */
  travellerName: string | null;
  news: string[];
}

function focusField(field: HajjFieldKey) {
  const element = document.getElementById(`f-${field}`);
  scrollToElement(element, 'center');
  const target = element?.matches('input, select')
    ? element
    : element?.querySelector<HTMLElement>('input, button');
  target?.focus({ preventScroll: true });
}

function useStoredValues(data: HajjPageData) {
  const [values, setValues] = useState<HajjFormValues>(EMPTY_FORM);
  const [isRestored, setIsRestored] = useState(false);
  const storageKey = `rihlaah-hajj-formulier-${data.orgSlug}-${data.seasonSlug}`;

  useEffect(() => {
    try {
      const stored = parseStoredValues(window.localStorage.getItem(storageKey));
      setValues({ ...stored, mates: Math.min(Math.max(stored.mates, 0), data.maxCompanions) });
    } catch {
      // Private mode: the answers last for this visit.
    }
    setIsRestored(true);
  }, [storageKey, data.maxCompanions]);

  useEffect(() => {
    if (!isRestored) {
      return;
    }
    try {
      if (values === EMPTY_FORM) {
        window.localStorage.removeItem(storageKey);
      } else {
        window.localStorage.setItem(storageKey, JSON.stringify(values));
      }
    } catch {
      // Private mode.
    }
  }, [isRestored, storageKey, values]);

  return { stored: values, setValues, isRestored };
}

function sentRegistrationOf(values: HajjFormValues, data: HajjPageData): SentRegistration {
  const isOther = data.features.other && values.who === 'other';
  const news = [values.news_mail && 'per e-mail', values.news_wa && 'via WhatsApp'];
  return {
    travellerName: isOther ? `${values.first_name.trim()} ${values.last_name.trim()}` : null,
    news: data.features.updates ? news.filter((way) => typeof way === 'string') : [],
  };
}

/** The answers with their errors. */
function useAnswers(data: HajjPageData, isAnother: boolean) {
  const { stored, setValues, isRestored } = useStoredValues(data);
  const values = withWhoDefault(stored, isAnother);
  const [errors, setErrors] = useState<HajjFormErrors>({});

  /** Shows the errors of these fields and returns the fields that have one. */
  const validate = (fields: HajjFieldKey[], next: HajjFormValues = values) => {
    const found = checkFields(fields, next, data);
    const cleared = Object.fromEntries(fields.map((field) => [field, undefined]));
    setErrors((current) => ({ ...current, ...cleared, ...found }));
    return fields.filter((field) => found[field]);
  };
  const change = <Field extends HajjFieldKey>(field: Field, value: HajjFormValues[Field]) => {
    setValues((current) => ({ ...current, [field]: value }));
    if (errors[field]) {
      validate([field], { ...values, [field]: value });
    }
  };
  const leave = (field: HajjFieldKey) => {
    if (values[field]) {
      validate([field]);
    }
  };
  return { values, setValues, isRestored, errors, setErrors, validate, change, leave };
}

type Answers = ReturnType<typeof useAnswers>;

/** Which of the three parts is open. */
function useParts({ validate }: Answers, openPhotos: () => void) {
  const [part, setPartState] = useState<HajjFormPart>(0);
  const setPart = (next: HajjFormPart) => {
    flushSync(() => setPartState(next));
    const card = document.querySelector('[data-hero-card]');
    if (card && card.getBoundingClientRect().top < 0) {
      card.scrollIntoView({ block: 'start' });
    }
  };
  const showProblem = (field: HajjFieldKey) => {
    if (PHOTO_FIELDS.includes(field)) {
      openPhotos();
    }
    setPart(partOf(field));
    focusField(field);
  };
  const nextPart = () => {
    const [problem] = validate(CHECKED_FIELDS.filter((field) => partOf(field) === part));
    if (problem) {
      focusField(problem);
    } else {
      setPart((part + 1) as HajjFormPart);
    }
  };
  return { part, setPart, setPartState, showProblem, nextPart };
}

type PhotoFiles = Partial<Record<NusukPhotoKind, File>>;

/**
 * The copies of the photos in this form. Those of the first person stay on this device for step 2;
 * those of somebody else last for this visit, so they never replace the photos of the first person.
 */
function usePhotoCopies(data: HajjPageData, isAnother: boolean) {
  const [visitFiles, setVisitFiles] = useState<PhotoFiles>({});
  const keep = async (kind: NusukPhotoKind, file: File) => {
    if (isAnother) {
      setVisitFiles((current) => ({ ...current, [kind]: file }));
    } else {
      await saveDevicePhoto(data, { personIndex: 0, kind, file });
    }
  };
  const forget = () => setVisitFiles({});
  const wipe = async () => {
    forget();
    if (!isAnother) {
      await clearDevicePhotos(data);
    }
  };
  return { visitFiles, keep, forget, wipe };
}

type PhotoCopies = ReturnType<typeof usePhotoCopies>;

/**
 * After a technical failure the form may go out without this photo; a refused picture is for the
 * visitor to fix.
 */
function useFailedPhoto(transport: HajjTransport, { setValues, setErrors }: Answers) {
  return (kind: NusukPhotoKind, isTechnical: boolean) => {
    const field = PATH_FIELD[kind];
    if (!isTechnical) {
      return setValues((current) => withoutPhotoFailed(current, field));
    }
    transport.track?.('submit_error', { target: `upload_${kind}` });
    setValues((current) => withPhotoFailed(current, field));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };
}

/** Sends a finished photo and keeps a copy. */
function usePhotoUpload(transport: HajjTransport, answers: Answers, copies: PhotoCopies) {
  const { setValues, setErrors } = answers;
  const noteFailed = useFailedPhoto(transport, answers);
  /** The text of what went wrong, or null. */
  const takePhoto = async (kind: NusukPhotoKind, file: File): Promise<string | null> => {
    const field = PATH_FIELD[kind];
    let result = await transport.upload(kind, file);
    if (!result.ok && result.code === 'DRAFT_EXPIRED') {
      setValues((current) => ({ ...current, ...NO_PHOTOS }));
      result = await transport.upload(kind, file);
    }
    if (!result.ok) {
      noteFailed(kind, !!result.isTechnical);
      return result.message;
    }
    const { path } = result;
    setValues((current) => withoutPhotoFailed({ ...current, [field]: path }, field));
    setErrors((current) => ({ ...current, [field]: undefined }));
    await copies.keep(kind, file);
    transport.track?.('photo_added', { target: kind });
    return null;
  };
  return takePhoto;
}

interface HajjFormOptions {
  data: HajjPageData;
  transport: HajjTransport;
  /** "Nog iemand aanmelden": somebody was registered from this device before. */
  isAnother: boolean;
  onRegistered: (registration: DeviceRegistration) => void;
}

/** Card #860: what the visitor typed so far, on the server. */
function usePotential({ data, transport }: HajjFormOptions, answers: Answers) {
  const [website, setWebsite] = useState('');
  const { savePotential, beaconPotential } = transport;
  const isSaved = data.state === 'open' && !data.isPreview;
  const potentialTransport = useMemo(
    () => (savePotential && isSaved ? { save: savePotential, beacon: beaconPotential } : null),
    [savePotential, beaconPotential, isSaved],
  );
  const potential = useHajjPotentialSender({
    storageKey: hajjPotentialStorageKey(data.orgSlug, data.seasonSlug),
    transport: potentialTransport,
    registration: toPayload(answers.values, data, website),
    isRestored: answers.isRestored,
  });
  return { potential, setWebsite };
}

type Potential = ReturnType<typeof usePotential>['potential'];

/** Sends the registration; saves of the potential wait for the answer. */
async function sendRegistration(
  transport: HajjTransport,
  potential: Potential,
  payload: Record<string, unknown>,
) {
  potential?.pause();
  const token = potential?.token;
  const result = await transport.submit({ ...payload, ...(token && { potential_token: token }) });
  if (result.ok) {
    potential?.finish();
  } else {
    potential?.resume();
  }
  return result;
}

interface SubmitParts {
  answers: Answers;
  photos: PhotoSection;
  parts: ReturnType<typeof useParts>;
  potential: Potential;
}

/** The block with the optional photos (card #861) and the question about an unsaved one. */
function usePhotoSection(answers: Answers) {
  const { values, errors, isRestored } = answers;
  const [isExpired, setIsExpired] = useState(false);
  const [refusals, setRefusals] = useState(0);
  const block = usePhotoBlock({
    isRestored,
    hasRestoredPhoto:
      !!(values.photo_path || values.passport_path) || unsentPhotosOf(values).length > 0,
    needsAttention: !!(errors.photo_path || errors.passport_path) || isExpired,
    attempt: refusals,
  });
  const unsaved = useUnsavedPhotos();
  const { noteStep } = unsaved;
  const photoSteps = useMemo(
    () => ({
      pasfoto: (step: PhotoToolStep) => noteStep('pasfoto', step),
      passport: (step: PhotoToolStep) => noteStep('passport', step),
    }),
    [noteStep],
  );
  const noteExpired = () => {
    setIsExpired(true);
    setRefusals((count) => count + 1);
  };
  return { block, unsaved, photoSteps, noteExpired };
}

type PhotoSection = ReturnType<typeof usePhotoSection>;

/** The open question about a photo that was not saved, and its two answers. */
function unsavedQuestion(
  { block, unsaved }: PhotoSection,
  setPart: (next: HajjFormPart) => void,
  send: (website: string) => unknown,
) {
  const kind = unsaved.askedFor;
  if (!kind) {
    return null;
  }
  return {
    back: () => {
      setPart(1);
      block.open();
      unsaved.close();
      const slot = document.getElementById(`f-${PATH_FIELD[kind]}`);
      scrollToElement(slot, 'center');
      slot?.focus({ preventScroll: true });
    },
    send: (website: string) => {
      unsaved.close();
      void send(website);
    },
  };
}

/** Puts a refusal of the server where the visitor can fix it. */
function showRefusal(
  failure: HajjFailure,
  { transport, answers, photos, parts }: SubmitParts & { transport: HajjTransport },
  setNotice: (notice: string) => void,
) {
  transport.track?.('submit_error', { target: failure.code ?? 'server' });
  if (failure.code === 'DRAFT_EXPIRED') {
    answers.setValues((current) => ({ ...current, ...NO_PHOTOS }));
    setNotice(PHOTOS_EXPIRED);
    photos.noteExpired();
    return parts.setPart(1);
  }
  const refused = toFormErrors(failure.fields ?? {});
  const field = ALL_FIELDS.find((name) => refused[name]);
  if (!field) {
    return setNotice(failure.message);
  }
  answers.setErrors((current) => ({ ...current, ...refused }));
  return parts.showProblem(field);
}

/** Sends the registration and puts every refusal where the visitor can fix it. */
function useSubmit(options: HajjFormOptions, context: SubmitParts) {
  const { answers, photos, parts, potential } = context;
  const { data, transport, onRegistered } = options;
  const { values, setValues, validate } = answers;
  const [notice, setNotice] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [sent, setSent] = useState<SentRegistration | null>(null);

  const refuse = (failure: HajjFailure) =>
    showRefusal(failure, { ...context, transport }, setNotice);

  // `isConfirmed`: the visitor chose to send without the photo they have not saved (card #861).
  const submit = async (website: string, isConfirmed = false) => {
    setNotice(null);
    if (parts.part < 2) {
      return parts.nextPart();
    }
    const [problem] = validate(CHECKED_FIELDS);
    if (problem) {
      return parts.showProblem(problem);
    }
    if (!isConfirmed && photos.unsaved.ask(values)) {
      return;
    }
    setIsSending(true);
    transport.track?.('submit_attempt');
    const payload = toPayload(values, data, website);
    const result = await sendRegistration(transport, potential, payload);
    setIsSending(false);
    if (!result.ok) {
      return refuse(result);
    }
    setSent(sentRegistrationOf(values, data));
    const missingPhotos = unsentPhotosOf(values);
    setValues(EMPTY_FORM);
    parts.setPartState(0);
    return onRegistered({
      registrationNumber: result.registrationNumber,
      companionCount: values.mates,
      ...(missingPhotos.length ? { missingPhotos } : {}),
    });
  };
  return { notice, setNotice, isSending, sent, submit };
}

export function useHajjForm(options: HajjFormOptions) {
  const { isAnother, onRegistered } = options;
  const answers = useAnswers(options.data, isAnother);
  const photoSection = usePhotoSection(answers);
  const parts = useParts(answers, photoSection.block.open);
  const copies = usePhotoCopies(options.data, isAnother);
  const takePhoto = usePhotoUpload(options.transport, answers, copies);
  const finish: HajjFormOptions['onRegistered'] = (registration) => {
    copies.forget();
    onRegistered(registration);
  };
  const { potential, setWebsite } = usePotential(options, answers);
  const { setNotice, ...sending } = useSubmit(
    { ...options, onRegistered: finish },
    { answers, photos: photoSection, parts, potential },
  );

  const wipe = async () => {
    answers.setValues(EMPTY_FORM);
    potential?.erase();
    answers.setErrors({});
    setNotice(null);
    parts.setPartState(0);
    await copies.wipe();
  };
  const { values, errors, change, leave } = answers;
  const { part, setPart, nextPart } = parts;
  const { visitFiles } = copies;
  const photos = { isAnother, visitFiles, takePhoto, wipe };
  const leaveField = () => potential?.flush();
  const saving = { setWebsite, leaveField };
  const question = unsavedQuestion(photoSection, setPart, (website) =>
    sending.submit(website, true),
  );
  const { block: photoBlock, photoSteps } = photoSection;
  return {
    values,
    errors,
    change,
    leave,
    part,
    setPart,
    nextPart,
    ...photos,
    ...sending,
    ...saving,
    photoBlock,
    photoSteps,
    question,
  };
}

export type HajjFormController = ReturnType<typeof useHajjForm>;
