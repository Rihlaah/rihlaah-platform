import { describe, expect, it } from 'vitest';

import {
  canEditRegistration,
  canSendPackageLink,
  parseRegistrationStatus,
  statusActionsFor,
} from '@/lib/services/hajj-dashboard/registration-status';

// Card #770: what an organiser may do with a registration in each status.

describe('parseRegistrationStatus', () => {
  it.each(['new', 'package_bought', 'no_package', 'converted', 'cancelled'])(
    'knows %s',
    (value) => {
      expect(parseRegistrationStatus(value)).toBe(value);
    },
  );

  it.each([null, undefined, '', 'paid', 'NEW'])('reads %s as no status', (value) => {
    expect(parseRegistrationStatus(value)).toBeNull();
  });
});

describe('statusActionsFor', () => {
  it.each([
    ['new', ['no_package', 'cancel']],
    ['package_bought', ['no_package', 'cancel']],
    ['no_package', ['cancel', 'reopen']],
    ['cancelled', ['reopen']],
    ['converted', []],
  ] as const)('offers the actions of %s', (status, actions) => {
    expect(statusActionsFor(status)).toEqual(actions);
  });
});

describe('canEditRegistration and canSendPackageLink', () => {
  it.each([
    ['new', true, true],
    ['package_bought', true, true],
    ['no_package', true, true],
    ['cancelled', true, false],
    ['converted', false, false],
  ] as const)('%s: edit %s, send link %s', (status, edit, send) => {
    expect(canEditRegistration(status)).toBe(edit);
    expect(canSendPackageLink(status)).toBe(send);
  });
});
