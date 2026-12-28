// Pure state logic of the Nusuk step guide (card #683). No React, no browser
// APIs: the components only call these functions, so they are unit-tested.

import { type HajjPhotoField, parseStoredPhotosFailed } from '@/lib/hajj-photo/unsent-photos';

export interface GuideStepRef {
  key: string;
  number: number;
  phase: number;
}

export interface GuideProgress {
  // step_key of the open step
  current: string;
  // step_key -> true
  done: Record<string, boolean>;
  // `${step_key}:${needIndex}` -> true
  checks: Record<string, boolean>;
  // Set once this device registered (guide step 1): step 1 then shows the confirmation.
  registrationNumber: string | null;
  // The numbers sent from this device before that one ("Nog iemand aanmelden"), oldest first.
  earlierRegistrationNumbers: string[];
  // The co-travellers announced in the FIRST registration of this device: step 2 shows a photo block
  // for each. "Nog iemand aanmelden" leaves the count alone, as it does the photos kept here.
  companionCount: number | null;
  // The photos that could not be uploaded with the latest registration.
  missingPhotos?: HajjPhotoField[];
  // The step to reopen when the visitor says they registered already: the step chosen in "Waar
  // bent u nu?" or the one they left through the reminder link. Null: the step after step 1.
  returnStepKey: string | null;
}

/** A registration sent from this device: its number and the co-travellers it announced. */
export interface DeviceRegistration {
  registrationNumber: string;
  companionCount: number;
  missingPhotos?: HajjPhotoField[];
}

export type GuideAction =
  | { type: 'restore'; progress: GuideProgress }
  | { type: 'goto'; stepKey: string }
  | { type: 'previous' }
  | { type: 'complete' }
  | { type: 'whereAmI'; stepKey: string }
  | { type: 'openRegisterStep' }
  | { type: 'alreadyRegistered' }
  | { type: 'toggleCheck'; checkKey: string }
  | ({ type: 'registered' } & DeviceRegistration);

const HASH_PATTERN = /^#stap-(\d+)(?:-.+)?$/;
// HAJJ-<year>-<sequence> (HAJJ-2027-00635, since 2026-12-11), or the older forms
// HAJ-<year>-<sequence> (HAJ-2027-0001) and HAJ-<year>-<month>-<sequence> (HAJ-2027-05-0001).
const REGISTRATION_NUMBER_PATTERN = /^(?:HAJJ-\d{4}-\d{5,6}|HAJ-\d{4}(?:-\d{2})?-\d{4,6})$/;
// Far above any season's max_persons; only guards against a tampered entry.
const MAX_STORED_COMPANIONS = 99;
const MAX_EARLIER_NUMBERS = 20;

/** Step 1 of the guide: registering with the organization. */
export const REGISTER_STEP_KEY = 'aanmelden';

export function createInitialProgress(steps: GuideStepRef[]): GuideProgress {
  return {
    current: steps[0]?.key ?? '',
    done: {},
    checks: {},
    registrationNumber: null,
    earlierRegistrationNumbers: [],
    companionCount: null,
    returnStepKey: null,
  };
}

function asRegistrationNumber(value: unknown): string | null {
  return typeof value === 'string' && REGISTRATION_NUMBER_PATTERN.test(value) ? value : null;
}

function asEarlierNumbers(value: unknown, latest: string | null): string[] {
  if (!latest || !Array.isArray(value)) {
    return [];
  }
  const numbers = value.map(asRegistrationNumber).filter((number) => number !== null);
  return [...new Set(numbers)].filter((number) => number !== latest).slice(-MAX_EARLIER_NUMBERS);
}

function asCompanionCount(value: unknown): number | null {
  const isCount =
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_STORED_COMPANIONS;
  return isCount ? value : null;
}

// Absent when nothing is missing, so an ordinary registration stores what it always did.
function asMissingPhotos(value: unknown): HajjPhotoField[] | undefined {
  const fields = parseStoredPhotosFailed(value);
  return fields.length ? fields : undefined;
}

function asStepKey(value: unknown, isKnown: (key: string) => boolean): string | null {
  return typeof value === 'string' && isKnown(value) ? value : null;
}

function indexOfStep(steps: GuideStepRef[], stepKey: string): number {
  return steps.findIndex((step) => step.key === stepKey);
}

function keepKnown(record: unknown, isKnown: (key: string) => boolean): Record<string, boolean> {
  if (!record || typeof record !== 'object') {
    return {};
  }
  const entries = Object.entries(record as Record<string, unknown>);
  return Object.fromEntries(
    entries.filter(([key, value]) => value === true && isKnown(key)),
  ) as Record<string, boolean>;
}

function parseDeviceFields(parsed: Partial<GuideProgress> | null, knownKeys: Set<string>) {
  const registrationNumber = asRegistrationNumber(parsed?.registrationNumber);
  return {
    registrationNumber,
    earlierRegistrationNumbers: asEarlierNumbers(
      parsed?.earlierRegistrationNumbers,
      registrationNumber,
    ),
    companionCount: asCompanionCount(parsed?.companionCount),
    missingPhotos: asMissingPhotos(parsed?.missingPhotos),
    returnStepKey: asStepKey(parsed?.returnStepKey, (key) => knownKeys.has(key)),
  };
}

/** Reads what localStorage held; anything unexpected falls back to the start. */
export function parseStoredProgress(raw: string | null, steps: GuideStepRef[]): GuideProgress {
  const initial = createInitialProgress(steps);
  if (!raw) {
    return initial;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<GuideProgress> | null;
    const keys = new Set(steps.map((step) => step.key));
    return {
      current: parsed?.current && keys.has(parsed.current) ? parsed.current : initial.current,
      done: keepKnown(parsed?.done, (key) => keys.has(key)),
      checks: keepKnown(parsed?.checks, (key) => keys.has(key.split(':')[0])),
      ...parseDeviceFields(parsed, keys),
    };
  } catch {
    return initial;
  }
}

export function stepHash(step: GuideStepRef): string {
  return `#stap-${step.number}-${step.key}`;
}

/** Accepts #stap-4-paspoort-en-pasfoto and the short #stap-4. */
export function parseStepHash(hash: string, steps: GuideStepRef[]): string | null {
  const match = HASH_PATTERN.exec(hash);
  const step = match ? steps.find((candidate) => candidate.number === Number(match[1])) : undefined;
  return step?.key ?? null;
}

export function firstOpenStepKey(steps: GuideStepRef[], progress: GuideProgress): string {
  return steps.find((step) => !progress.done[step.key])?.key ?? steps[steps.length - 1]?.key ?? '';
}

export interface StartStepInput {
  steps: GuideStepRef[];
  stored: GuideProgress;
  hashStepKey: string | null;
  hasStoredProgress: boolean;
}

/** On load: the hash step, else the stored step, else the first step not done. */
export function resolveStartStep(input: StartStepInput): string {
  if (input.hashStepKey) {
    return input.hashStepKey;
  }
  return input.hasStoredProgress
    ? input.stored.current
    : firstOpenStepKey(input.steps, input.stored);
}

function moveTo(progress: GuideProgress, stepKey: string): GuideProgress {
  return { ...progress, current: stepKey };
}

/** "Gelukt": mark the open step done and open the next one (the last stays open). */
export function completeStep(steps: GuideStepRef[], progress: GuideProgress): GuideProgress {
  const index = indexOfStep(steps, progress.current);
  const nextKey = steps[Math.min(index + 1, steps.length - 1)]?.key ?? progress.current;
  return { ...progress, current: nextKey, done: { ...progress.done, [progress.current]: true } };
}

export function previousStep(steps: GuideStepRef[], progress: GuideProgress): GuideProgress {
  const index = indexOfStep(steps, progress.current);
  return moveTo(progress, steps[Math.max(index - 1, 0)]?.key ?? progress.current);
}

/**
 * "Waar bent u nu?": every earlier step gets a check except step 1 (registering is only done by
 * registering or by saying so), the chosen step opens. Step 1 is where to go back to from there.
 */
export function markEarlierStepsDone(
  steps: GuideStepRef[],
  progress: GuideProgress,
  stepKey: string,
): GuideProgress {
  const index = indexOfStep(steps, stepKey);
  if (index < 0) {
    return progress;
  }
  const earlier = steps
    .slice(0, index)
    .filter((step) => step.key !== REGISTER_STEP_KEY)
    .map((step) => [step.key, true] as const);
  return {
    ...progress,
    current: stepKey,
    done: { ...progress.done, ...Object.fromEntries(earlier) },
    returnStepKey: stepKey === REGISTER_STEP_KEY ? null : stepKey,
  };
}

/** Whether the reminder "U heeft zich nog niet aangemeld" shows above the open step. */
export function showsRegistrationReminder(steps: GuideStepRef[], progress: GuideProgress): boolean {
  const hasRegisterStep = indexOfStep(steps, REGISTER_STEP_KEY) >= 0;
  return (
    hasRegisterStep && !progress.done[REGISTER_STEP_KEY] && progress.current !== REGISTER_STEP_KEY
  );
}

/** Reminder link "Naar stap 1": open step 1 and remember the step the visitor came from. */
export function openRegisterStep(steps: GuideStepRef[], progress: GuideProgress): GuideProgress {
  if (indexOfStep(steps, REGISTER_STEP_KEY) < 0) {
    return progress;
  }
  const cameFrom =
    progress.current === REGISTER_STEP_KEY ? progress.returnStepKey : progress.current;
  return { ...moveTo(progress, REGISTER_STEP_KEY), returnStepKey: cameFrom };
}

/** "Ik heb mij al aangemeld": step 1 done on this device, back to where the visitor came from. */
export function markAlreadyRegistered(
  steps: GuideStepRef[],
  progress: GuideProgress,
): GuideProgress {
  const index = indexOfStep(steps, REGISTER_STEP_KEY);
  if (index < 0) {
    return progress;
  }
  const next = progress.returnStepKey ?? steps[index + 1]?.key ?? progress.current;
  return {
    ...progress,
    current: next,
    done: { ...progress.done, [REGISTER_STEP_KEY]: true },
    returnStepKey: null,
  };
}

/** "Nog iemand aanmelden" was sent: the new number, and the open step stays open. */
function markAnotherRegistered(
  progress: GuideProgress,
  { registrationNumber, missingPhotos }: DeviceRegistration,
): GuideProgress {
  const earlier = [...progress.earlierRegistrationNumbers, progress.registrationNumber];
  return {
    ...progress,
    registrationNumber,
    earlierRegistrationNumbers: asEarlierNumbers(earlier, registrationNumber),
    missingPhotos: asMissingPhotos(missingPhotos),
  };
}

/** After the first registration: step 1 is done and the step after it opens. */
export function markRegistered(
  steps: GuideStepRef[],
  progress: GuideProgress,
  registration: DeviceRegistration,
): GuideProgress {
  if (progress.registrationNumber) {
    return markAnotherRegistered(progress, registration);
  }
  const index = indexOfStep(steps, REGISTER_STEP_KEY);
  const next = steps[index + 1]?.key ?? progress.current;
  return {
    ...progress,
    current: index < 0 ? progress.current : next,
    done: index < 0 ? progress.done : { ...progress.done, [REGISTER_STEP_KEY]: true },
    registrationNumber: registration.registrationNumber,
    companionCount: asCompanionCount(registration.companionCount),
    missingPhotos: asMissingPhotos(registration.missingPhotos),
    returnStepKey: null,
  };
}

export function toggleCheck(progress: GuideProgress, checkKey: string): GuideProgress {
  const checks = { ...progress.checks };
  if (checks[checkKey]) {
    delete checks[checkKey];
  } else {
    checks[checkKey] = true;
  }
  return { ...progress, checks };
}

type StepAction = Exclude<GuideAction, { type: 'restore' | 'toggleCheck' | 'registered' }>;

function reduceStepAction(
  steps: GuideStepRef[],
  progress: GuideProgress,
  action: StepAction,
): GuideProgress {
  switch (action.type) {
    case 'goto':
      return indexOfStep(steps, action.stepKey) < 0 ? progress : moveTo(progress, action.stepKey);
    case 'previous':
      return previousStep(steps, progress);
    case 'complete':
      return completeStep(steps, progress);
    case 'whereAmI':
      return markEarlierStepsDone(steps, progress, action.stepKey);
    case 'openRegisterStep':
      return openRegisterStep(steps, progress);
    case 'alreadyRegistered':
      return markAlreadyRegistered(steps, progress);
  }
}

export function guideReducer(
  steps: GuideStepRef[],
  progress: GuideProgress,
  action: GuideAction,
): GuideProgress {
  switch (action.type) {
    case 'restore':
      return action.progress;
    case 'toggleCheck':
      return toggleCheck(progress, action.checkKey);
    case 'registered':
      return markRegistered(steps, progress, action);
    default:
      return reduceStepAction(steps, progress, action);
  }
}

export interface PhaseProgress {
  phase: number;
  total: number;
  done: number;
}

/** Per phase how many steps are done: the phase bar fills by DONE steps. */
export function phaseProgressOf(steps: GuideStepRef[], progress: GuideProgress): PhaseProgress[] {
  const phases = [...new Set(steps.map((step) => step.phase))].sort(
    (first, second) => first - second,
  );
  return phases.map((phase) => {
    const inPhase = steps.filter((step) => step.phase === phase);
    return {
      phase,
      total: inPhase.length,
      done: inPhase.filter((step) => progress.done[step.key]).length,
    };
  });
}

export function storageKeyFor(orgSlug: string, seasonSlug: string): string {
  return `rihlaah-hajj-${orgSlug}-${seasonSlug}`;
}

export const WHERE_AM_I_CHOICES = [
  { stepKey: REGISTER_STEP_KEY, labelKey: 'guide.where.choices.justStarted' },
  { stepKey: 'paspoort-en-pasfoto', labelKey: 'guide.where.choices.hasAccount' },
  { stepKey: 'e-wallet', labelKey: 'guide.where.choices.approved' },
] as const;
