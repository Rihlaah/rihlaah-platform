import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #586: dependents (co-bookers without an own e-mail) must get the same
// passport-validity mail (sent to the main booker) and organizer alerts as
// pilgrims with an own e-mail address.

process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

interface BookingPilgrimRow {
  id: string;
  type: string;
  first_name: string;
  last_name: string;
  email: string | null;
  pilgrim_id: string;
  passport_document_url: null;
  pilgrims: { email: string | null; passport_expiry_date: string | null };
}

let bookingPilgrims: BookingPilgrimRow[] = [];

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => {
      const builder = {
        select: () => builder,
        eq: () => builder,
        single: async () => ({
          data: {
            id: 'booking-1',
            trip_id: 'trip-1',
            trip: {
              id: 'trip-1',
              trip_name: 'Umrah 2030',
              start_date: '2030-01-01',
              end_date: '2030-01-10',
            },
            booking_pilgrims: bookingPilgrims,
          },
          error: null,
        }),
      };
      return builder;
    },
  }),
}));

vi.mock('@/lib/actions/branding', () => ({
  getOrganizationBranding: vi.fn(async () => ({ branding: { companyName: 'Test Org' } })),
}));

const raiseOrgAlertMock = vi.fn();
vi.mock('@/lib/services/alerts/raise-org-alert', () => ({
  raiseOrgAlert: (_client: unknown, alert: unknown) => raiseOrgAlertMock(alert),
}));

const sendPassportUpdateLinkMock = vi.fn();
vi.mock('@/lib/services/pilgrim/passport-update-link-service', () => ({
  sendPassportUpdateLink: (input: unknown) => sendPassportUpdateLinkMock(input),
}));

const sendActivationEmailMock = vi.fn();
vi.mock('@/lib/services/pilgrim/pilgrim-account-service', () => ({
  checkUserIsActive: vi.fn(async () => true),
  ensurePublicUser: vi.fn(),
  provisionPilgrimLogin: vi.fn(),
  findPilgrimUserRecord: vi.fn(async () => ({ id: 'user-main' })),
  sendActivationEmail: (input: unknown) => sendActivationEmailMock(input),
  updatePilgrimStatus: vi.fn(),
}));

const sendBrandedPassportExpiryAlertMock = vi.fn();
vi.mock('@/lib/email/passport-expiry', () => ({
  sendBrandedPassportExpiryAlert: (params: unknown) => sendBrandedPassportExpiryAlertMock(params),
}));

const TOO_EARLY = '2030-02-01';
const VALID = '2040-01-01';

function buildPilgrim(
  overrides: Partial<BookingPilgrimRow> & { expiry: string },
): BookingPilgrimRow {
  const { expiry, ...rest } = overrides;
  return {
    id: 'bp-main',
    type: 'main',
    first_name: 'Bilal',
    last_name: 'Booker',
    email: 'booker@example.test',
    pilgrim_id: 'p-main',
    passport_document_url: null,
    pilgrims: { email: rest.email ?? 'booker@example.test', passport_expiry_date: expiry },
    ...rest,
  };
}

function buildDependent(index: number): BookingPilgrimRow {
  return {
    ...buildPilgrim({ expiry: TOO_EARLY }),
    id: `bp-dep-${index}`,
    type: 'additional',
    first_name: `Kind${index}`,
    last_name: 'Booker',
    email: null,
    pilgrim_id: `p-dep-${index}`,
    pilgrims: { email: null, passport_expiry_date: TOO_EARLY },
  };
}

async function activate() {
  const { activatePilgrimsForBooking } =
    await import('@/lib/services/booking/booking-completion-service');
  return activatePilgrimsForBooking({ bookingId: 'booking-1', organizationId: 'org-1' });
}

function alertsFor(pilgrimId: string, title: string) {
  return raiseOrgAlertMock.mock.calls
    .map(([alert]) => alert)
    .filter((alert) => alert.pilgrimId === pilgrimId && alert.title === title);
}

const PASSPORT_TITLE = 'Paspoort risico (Early Warning)';
const VISA_TITLE = 'Visum aanvraag starten';

beforeEach(() => {
  bookingPilgrims = [buildPilgrim({ expiry: VALID }), buildDependent(1)];
  raiseOrgAlertMock.mockResolvedValue('created');
  sendPassportUpdateLinkMock.mockResolvedValue({ sent: true, tokenId: 't', recipient: 'x' });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('activatePilgrimsForBooking (dependent without own e-mail)', () => {
  it('raises the passport alert naming the dependent and the main booker', async () => {
    await activate();

    const [alert] = alertsFor('p-dep-1', PASSPORT_TITLE);
    expect(alert).toMatchObject({ category: 'documentation', urgency: 'high' });
    expect(alert.message).toBe(
      'Pelgrim Kind1 Booker (meereiziger van hoofdboeker Bilal Booker) heeft zojuist gegevens ingevuld. Het paspoort verloopt echter binnen 6 maanden na vertrek van reis: Umrah 2030.',
    );
  });

  it('raises the visa alert for the dependent', async () => {
    await activate();

    const [alert] = alertsFor('p-dep-1', VISA_TITLE);
    expect(alert).toMatchObject({ category: 'operational', urgency: 'medium' });
    expect(alert.message).toBe(
      'Gegevens compleet voor pelgrim Kind1 Booker. Start de visumprocedure.',
    );
  });

  it('sends the passport update link for the dependent without an activation mail', async () => {
    const result = await activate();

    expect(sendPassportUpdateLinkMock).toHaveBeenCalledWith({
      pilgrimId: 'p-dep-1',
      tripId: 'trip-1',
    });
    expect(sendActivationEmailMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ activated: 1, skipped: 1, accountPagesMissing: 0 });
  });

  // Card #819: no mail went out, so the caller must not hear that one was sent.
  it('counts a pilgrim whose app has no account pages apart, not as activated', async () => {
    sendActivationEmailMock.mockResolvedValue('no_account_pages');

    expect(await activate()).toEqual({ activated: 0, skipped: 1, accountPagesMissing: 1 });
  });

  it('sends one link per dependent when several passports are too short', async () => {
    bookingPilgrims = [buildPilgrim({ expiry: VALID }), buildDependent(1), buildDependent(2)];

    await activate();

    const pilgrimIds = sendPassportUpdateLinkMock.mock.calls.map(([input]) => input.pilgrimId);
    expect(pilgrimIds.sort()).toEqual(['p-dep-1', 'p-dep-2']);
    expect(alertsFor('p-dep-2', PASSPORT_TITLE)).toHaveLength(1);
  });

  it('keeps the existing alert text and recipient for a pilgrim with an own e-mail', async () => {
    bookingPilgrims = [buildPilgrim({ expiry: TOO_EARLY })];

    await activate();

    const [alert] = alertsFor('p-main', PASSPORT_TITLE);
    expect(alert.message).toBe(
      'Pelgrim Bilal Booker heeft zojuist gegevens ingevuld. Het paspoort verloopt echter binnen 6 maanden na vertrek van reis: Umrah 2030.',
    );
    expect(alertsFor('p-main', VISA_TITLE)).toHaveLength(1);
    expect(sendPassportUpdateLinkMock).toHaveBeenCalledWith({
      pilgrimId: 'p-main',
      tripId: 'trip-1',
    });
  });

  it('does not send the fallback mail when an active link already exists', async () => {
    sendPassportUpdateLinkMock.mockResolvedValue({ sent: false, reason: 'active_token_exists' });

    await activate();

    expect(sendBrandedPassportExpiryAlertMock).not.toHaveBeenCalled();
  });
});
