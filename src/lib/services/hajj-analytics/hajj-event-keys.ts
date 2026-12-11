// Card #687: the shapes of the free-form parts of an analytics event (CONTRACT §1). Shared by the
// ingest schema and the browser tracker, so a bad key is dropped before it can refuse a batch.
export const HAJJ_MAX_EVENTS_PER_BATCH = 20;
export const HAJJ_STEP_KEY_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const HAJJ_STEP_KEY_MAX_LENGTH = 64;
export const HAJJ_TARGET_PATTERN = /^[a-zA-Z0-9_.-]{1,64}$/;

export function isHajjStepKey(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= HAJJ_STEP_KEY_MAX_LENGTH &&
    HAJJ_STEP_KEY_PATTERN.test(value)
  );
}

export function isHajjTarget(value: unknown): value is string {
  return typeof value === 'string' && HAJJ_TARGET_PATTERN.test(value);
}
