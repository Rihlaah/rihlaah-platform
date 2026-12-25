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

export function statusActionsFor(status: HajjRegistrationStatus): readonly HajjStatusAction[] {
  return ACTIONS[status];
}

export function canEditRegistration(status: HajjRegistrationStatus): boolean {
  return status !== 'converted';
}

/** Card #772: only a bought package can be converted to a trip. */
export function canConvertRegistration(status: HajjRegistrationStatus): boolean {
  return status === 'package_bought';
}

export function canSendPackageLink(status: HajjRegistrationStatus): boolean {
  return status !== 'converted' && status !== 'cancelled';
}
