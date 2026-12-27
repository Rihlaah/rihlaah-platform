import { describe, expect, it } from 'vitest';

import { splitRecipients } from '@/lib/services/hajj-package-request/bulk-request';

import { listRow } from '../../../../stubs/hajj-list-row';

// Card #764: who gets the mail of a request. The dialog and the server use the same rule.

const ASKED_AT = '2026-12-02T09:00:00Z';

const NEW = listRow({ id: 'new' });
const ASKED = listRow({ id: 'asked', packageCheckRequestedAt: ASKED_AT });
const NO_PACKAGE = listRow({ id: 'no-package', status: 'no_package' });
const BOUGHT = listRow({ id: 'bought', status: 'package_bought', detailsState: 'not_requested' });
const SUBMITTED = { ...BOUGHT, id: 'submitted', detailsState: 'submitted' as const };
const COMPLETE = { ...BOUGHT, id: 'complete', detailsState: 'complete' as const };
const DETAILS_ASKED = { ...BOUGHT, id: 'details-asked', detailsRequestedAt: ASKED_AT };
const CANCELLED = listRow({ id: 'cancelled', status: 'cancelled' });
const CONVERTED = listRow({ id: 'converted', status: 'converted' });
const EVERYONE = [
  NEW,
  ASKED,
  NO_PACKAGE,
  BOUGHT,
  SUBMITTED,
  COMPLETE,
  DETAILS_ASKED,
  CANCELLED,
  CONVERTED,
];

function split(step: 'package_check' | 'details', includeAsked = false) {
  const { recipients, skipped } = splitRecipients(EVERYONE, { step, includeAsked });
  return {
    recipients: recipients.map(({ id }) => id),
    skipped: Object.fromEntries(skipped.map(({ row, reason }) => [row.id, reason])),
  };
}

describe('splitRecipients', () => {
  it('asks for the package where none is reported and nobody asked yet', () => {
    expect(split('package_check')).toEqual({
      recipients: ['new', 'no-package'],
      skipped: {
        asked: 'already_asked',
        bought: 'package_reported',
        submitted: 'package_reported',
        complete: 'package_reported',
        'details-asked': 'package_reported',
        cancelled: 'cancelled',
        converted: 'converted',
      },
    });
  });

  it('asks for the details where they are not complete', () => {
    expect(split('details')).toEqual({
      recipients: ['bought', 'submitted'],
      skipped: {
        new: 'package_not_reported',
        asked: 'package_not_reported',
        'no-package': 'no_package',
        complete: 'details_complete',
        'details-asked': 'already_asked',
        cancelled: 'cancelled',
        converted: 'converted',
      },
    });
  });

  it('asks again only when that is chosen', () => {
    expect(split('package_check', true).recipients).toEqual(['new', 'asked', 'no-package']);
    expect(split('details', true).recipients).toEqual(['bought', 'submitted', 'details-asked']);
  });

  it('leaves out a customer without an e-mail address', () => {
    const row = listRow({ email: '' });

    expect(splitRecipients([row], { step: 'package_check', includeAsked: false }).skipped).toEqual([
      { row, reason: 'no_email' },
    ]);
  });
});
