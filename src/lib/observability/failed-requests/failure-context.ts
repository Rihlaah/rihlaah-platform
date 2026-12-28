import { AsyncLocalStorage } from 'node:async_hooks';

import { type FailureSlot, registerFailureSlotStorage } from './failure-slot';

const storage = registerFailureSlotStorage(() => new AsyncLocalStorage<FailureSlot>());

export function runWithFailureSlot<Result>(slot: FailureSlot, task: () => Result): Result {
  return storage.run(slot, task);
}
