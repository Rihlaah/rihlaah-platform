import { beforeEach, describe, expect, it, vi } from 'vitest';

import { alertHajjConversionProblems } from '@/lib/services/hajj-conversion/conversion-alerts';

// Card #819: a conversion that could not invite, because the app has no account pages, stays on
// the alert list with that reason.

const raiseOrgAlert = vi.hoisted(() => vi.fn());

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/alerts/raise-org-alert', () => ({ raiseOrgAlert }));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({}) }));

beforeEach(() => vi.clearAllMocks());

describe('alertHajjConversionProblems', () => {
  it('says that no activation mail went out for lack of account pages', async () => {
    await alertHajjConversionProblems({
      organizationId: 'org-1',
      registrationNumber: 'H-7',
      tripId: 'trip-1',
      documents: [],
      persons: [
        {
          personId: 'p1',
          pilgrimId: 'pilgrim-1',
          name: 'Ahmed Ali',
          isMainApplicant: true,
          account: 'no_account_pages',
          alreadyOnTrip: false,
        },
      ] as never,
    });

    expect(raiseOrgAlert).toHaveBeenCalledTimes(1);
    expect(raiseOrgAlert.mock.calls[0][1]).toMatchObject({
      pilgrimId: 'pilgrim-1',
      title: 'Geen activatiemail verstuurd',
      message:
        "Bij het omzetten van aanmelding H-7 is er geen activatiemail verstuurd aan Ahmed Ali: geen accountpagina's ingesteld voor deze app.",
    });
  });

  it('says that a disabled app took no account', async () => {
    await alertHajjConversionProblems({
      organizationId: 'org-1',
      registrationNumber: 'H-7',
      tripId: 'trip-1',
      documents: [],
      persons: [{ pilgrimId: 'pilgrim-1', name: 'Ahmed Ali', account: 'app_disabled' }] as never,
    });

    expect(raiseOrgAlert.mock.calls[0][1]).toMatchObject({
      title: 'Hadj: account niet aangemaakt',
      message:
        'Bij het omzetten van aanmelding H-7 is geen account gemaakt voor Ahmed Ali. De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.',
    });
  });
});
