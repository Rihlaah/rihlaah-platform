// Card #819: the backend adds nobody to a company whose app is disabled. It says so with one stable
// code, as the error code of provision-account or in a database refusal.

export const APP_DISABLED_CODE = 'app_disabled';

export class AppDisabledError extends Error {
  readonly errorCode = APP_DISABLED_CODE;

  constructor() {
    super('the app of this company is disabled');
    this.name = 'AppDisabledError';
  }
}

const CARRIERS = ['errorCode', 'details', 'message'] as const;

export function isAppDisabled(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const fields = error as Partial<Record<(typeof CARRIERS)[number], unknown>>;
  return CARRIERS.some((name) => {
    const value = fields[name];
    return typeof value === 'string' && value.includes(APP_DISABLED_CODE);
  });
}

/** For a database answer: its own error text would be lost in the caller's. */
export function throwIfAppDisabled(error: unknown): void {
  if (isAppDisabled(error)) {
    throw new AppDisabledError();
  }
}
