// Pure state logic of the Nusuk step guide (card #683). No React, no browser
// APIs: the components only call these functions, so they are unit-tested.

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
  // The number of co-travellers announced in that registration: step 2 shows a photo block for each.
  companionCount: number | null;
}

/** A registration sent from this device: its number and the co-travellers it announced. */
export interface DeviceRegistration {
  registrationNumber: string;
  companionCount: number;
}

export type GuideAction =
  | { type: 'restore'; progress: GuideProgress }
  | { type: 'goto'; stepKey: string }
  | { type: 'previous' }
  | { type: 'complete' }
  | { type: 'whereAmI'; stepKey: string }
  | { type: 'toggleCheck'; checkKey: string }
  | ({ type: 'registered' } & DeviceRegistration);

const HASH_PATTERN = /^#stap-(\d+)(?:-.+)?$/;
// HAJ-<upper(season slug)>-<sequence>, e.g. HAJ-2027-0001 (schema-final.md).
const REGISTRATION_NUMBER_PATTERN = /^HAJ-[A-Z0-9-]{1,100}-\d{4,6}$/;
// Far above any season's max_persons; only guards against a tampered entry.
const MAX_STORED_COMPANIONS = 99;

/** Step 1 of the guide: registering with the organization. */
export const REGISTER_STEP_KEY = 'aanmelden';

export function createInitialProgress(steps: GuideStepRef[]): GuideProgress {
  return {
    current: steps[0]?.key ?? '',
    done: {},
    checks: {},
    registrationNumber: null,
    companionCount: null,
  };
}

function asRegistrationNumber(value: unknown): string | null {
  return typeof value === 'string' && REGISTRATION_NUMBER_PATTERN.test(value) ? value : null;
}

function asCompanionCount(value: unknown): number | null {
  const isCount =
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_STORED_COMPANIONS;
  return isCount ? value : null;
}

/** The registration number stored on this device, without needing the steps. */
export function readStoredRegistrationNumber(raw: string | null): string | null {
  try {
    const parsed = raw ? (JSON.parse(raw) as Partial<GuideProgress> | null) : null;
    return asRegistrationNumber(parsed?.registrationNumber);
  } catch {
    return null;
  }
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
      registrationNumber: asRegistrationNumber(parsed?.registrationNumber),
      companionCount: asCompanionCount(parsed?.companionCount),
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

/** "Waar bent u nu?": every earlier step gets a check, the chosen step opens. */
export function markEarlierStepsDone(
  steps: GuideStepRef[],
  progress: GuideProgress,
  stepKey: string,
): GuideProgress {
  const index = indexOfStep(steps, stepKey);
  if (index < 0) {
    return progress;
  }
  const earlier = steps.slice(0, index).map((step) => [step.key, true] as const);
  return {
    ...progress,
    current: stepKey,
    done: { ...progress.done, ...Object.fromEntries(earlier) },
  };
}

/** After a successful registration: step 1 is done and the step after it opens. */
export function markRegistered(
  steps: GuideStepRef[],
  progress: GuideProgress,
  registration: DeviceRegistration,
): GuideProgress {
  const index = indexOfStep(steps, REGISTER_STEP_KEY);
  const next = steps[index + 1]?.key ?? progress.current;
  return {
    ...progress,
    current: index < 0 ? progress.current : next,
    done: index < 0 ? progress.done : { ...progress.done, [REGISTER_STEP_KEY]: true },
    registrationNumber: registration.registrationNumber,
    companionCount: asCompanionCount(registration.companionCount),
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

export function guideReducer(
  steps: GuideStepRef[],
  progress: GuideProgress,
  action: GuideAction,
): GuideProgress {
  switch (action.type) {
    case 'restore':
      return action.progress;
    case 'goto':
      return indexOfStep(steps, action.stepKey) < 0 ? progress : moveTo(progress, action.stepKey);
    case 'previous':
      return previousStep(steps, progress);
    case 'complete':
      return completeStep(steps, progress);
    case 'whereAmI':
      return markEarlierStepsDone(steps, progress, action.stepKey);
    case 'toggleCheck':
      return toggleCheck(progress, action.checkKey);
    case 'registered':
      return markRegistered(steps, progress, action);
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

/** The three "Waar bent u nu?" choices (contract §4): step keys. */
export const WHERE_AM_I_CHOICES = [
  { stepKey: REGISTER_STEP_KEY, label: 'Ik begin net' },
  { stepKey: 'paspoort-en-pasfoto', label: 'Ik heb al een Nusuk-account' },
  { stepKey: 'e-wallet', label: 'Mijn aanvraag is goedgekeurd' },
] as const;
