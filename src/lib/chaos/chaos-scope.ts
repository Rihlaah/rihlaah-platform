import { AsyncLocalStorage } from 'node:async_hooks';

import { isChaosEnabled } from './chaos-config';

export interface ChaosScope {
  organizationId: string;
}

const scopeStorage = new AsyncLocalStorage<ChaosScope>();

export function currentChaosScope(): ChaosScope | undefined {
  return scopeStorage.getStore();
}

// Disabled: calls `run` directly, no AsyncLocalStorage involved.
export function runWithChaosScope<T>(
  scope: ChaosScope,
  run: () => T,
  env: NodeJS.ProcessEnv = process.env,
): T {
  if (!isChaosEnabled(env)) {
    return run();
  }
  return scopeStorage.run(scope, run);
}
