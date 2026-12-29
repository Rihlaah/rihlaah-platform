/**
 * Where a shared 500 helper leaves the caught error for the request that is being handled, so the
 * report carries the original stack. No Node import here on purpose: api-error.ts is also bundled
 * for the browser. failure-context.ts registers the storage on the server; without it, noting an
 * error does nothing.
 */
export interface FailureSlot {
  error?: unknown;
}

export interface FailureSlotStorage {
  getStore(): FailureSlot | undefined;
  run<Result>(slot: FailureSlot, task: () => Result): Result;
}

const STORAGE_KEY = Symbol.for('rihlaah.failed-request-slot');

type StorageHolder = { [STORAGE_KEY]?: FailureSlotStorage };

export function registerFailureSlotStorage(create: () => FailureSlotStorage): FailureSlotStorage {
  const holder = globalThis as StorageHolder;
  holder[STORAGE_KEY] ??= create();
  return holder[STORAGE_KEY];
}

export function noteRouteError(error: unknown): void {
  const slot = (globalThis as StorageHolder)[STORAGE_KEY]?.getStore();
  // A later note of only a name or a code must not replace the Error with its stack.
  if (slot && (error instanceof Error || !(slot.error instanceof Error))) {
    slot.error = error;
  }
}
