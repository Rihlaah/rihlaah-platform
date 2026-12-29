// Card #770: the statuses of a Hajj registration and what an organiser may do in each. Kept free of
// server-only imports: the list filter, the detail page and the API use the same rules. The database
// refuses anything else, so this only decides what is offered.

export const HAJJ_REGISTRATION_STATUSES = [
  'new',
  'package_bought',
  'no_package',
  'converted',
  'cancelled',
] as const;

export type HajjRegistrationStatus = (typeof HAJJ_REGISTRATION_STATUSES)[number];

/**
 * Card #764: what the organiser reads: the status, or how far an open one is. `waiting` was asked for
 * its package, `ready` can be converted now. The database decides (hajj_display_status).
 */
export type HajjDisplayStatus = HajjRegistrationStatus | 'waiting' | 'ready';

const DISPLAY_STATUSES: readonly HajjDisplayStatus[] = [
  ...HAJJ_REGISTRATION_STATUSES,
  'waiting',
  'ready',
];

export const HAJJ_STATUS_ACTIONS = ['no_package', 'cancel', 'reopen'] as const;

export type HajjStatusAction = (typeof HAJJ_STATUS_ACTIONS)[number];

const ACTIONS: Record<HajjRegistrationStatus, readonly HajjStatusAction[]> = {
  new: ['no_package', 'cancel'],
  package_bought: ['no_package', 'cancel'],
  no_package: ['cancel', 'reopen'],
  cancelled: ['reopen'],
  converted: [],
};

export function parseRegistrationStatus(value: unknown): HajjRegistrationStatus | null {
  return HAJJ_REGISTRATION_STATUSES.find((status) => status === value) ?? null;
}

export function parseDisplayStatus(value: unknown): HajjDisplayStatus | null {
  return DISPLAY_STATUSES.find((status) => status === value) ?? null;
}

/** Both statuses of a row; without a known display status the status itself is shown. */
export function statusesOf(status: string, displayStatus: string | undefined) {
  const stored = parseRegistrationStatus(status) ?? 'new';
  return { status: stored, displayStatus: parseDisplayStatus(displayStatus) ?? stored };
}

export function statusActionsFor(status: HajjRegistrationStatus): readonly HajjStatusAction[] {
  return ACTIONS[status];
}

export function canEditRegistration(status: HajjRegistrationStatus): boolean {
  return status !== 'converted';
}

/** Card #764: a registration the organiser can still do something with. */
export function isOpenRegistration(status: HajjRegistrationStatus): boolean {
  return status !== 'converted' && status !== 'cancelled';
}

/** Card #772: only a bought package can be converted to a trip. */
export function canConvertRegistration(status: HajjRegistrationStatus): boolean {
  return status === 'package_bought';
}

/** Card #830: the two things an organiser asks a customer, each in a mail of its own. */
export const HAJJ_REQUEST_STEPS = ['package_check', 'details'] as const;

export type HajjRequestStep = (typeof HAJJ_REQUEST_STEPS)[number];

const REQUEST_STEPS: Record<HajjRegistrationStatus, HajjRequestStep | null> = {
  new: 'package_check',
  // A "no" can still become a "yes".
  no_package: 'package_check',
  package_bought: 'details',
  cancelled: null,
  converted: null,
};

/** What the customer can be asked now; null once the registration is closed. */
export function requestStepFor(status: HajjRegistrationStatus): HajjRequestStep | null {
  return REQUEST_STEPS[status];
}
