import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #647 follow-up: after a PARTIAL completion every post-completion step
// acts only on the token's persons; a full token still covers everyone.

process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'test-resend-key';

const rpc = vi.fn();
const verifiedPilgrimIds = vi.fn();
const raiseOrgAlert = vi.fn();
const startAppAccessSafely = vi.fn();
const storageMove = vi.fn(async () => ({ error: null }));

const BOOKING_PILGRIMS = ['main', 'nadia', 'ilyas'].map((name) => ({
  id: `bp-${name}`,
  type: name === 'main' ? 'main' : 'dependent',
  first_name: name,
  last_name: 'Test',
  email: `${name}@example.com`,
  pilgrim_id: `pl-${name}`,
  passport_document_url: `https://x/pilgrim-documents/drafts/${name}/doc.pdf`,
  passport_photo_url: null,
  pilgrims: { email: `${name}@example.com`, passport_expiry_date: null },
}));

const TOKEN_ROW = {
  booking_id: 'booking-1',
  expires_at: '2999-01-01T00:00:00Z',
  used_at: null,
  bookings: { organization_id: 'org-1', version: 1, trip_id: 'trip-1' },
};

function chain(result: { data: unknown; error: unknown }) {
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'in', 'not', 'limit', 'insert', 'update']) {
    builder[method] = () => builder;
  }
  builder.single = async () => result;
  builder.maybeSingle = async () => result;
  return builder;
}

function pilgrimsTable() {
  return {
    update: () => ({
      in: async (_column: string, ids: string[]) => {
        verifiedPilgrimIds(ids);
        return { error: null };
      },
    }),
    select: () => chain({ data: [], error: null }),
  };
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    rpc,
    storage: {
      from: () => ({
        move: storageMove,
        remove: vi.fn(),
        getPublicUrl: () => ({ data: { publicUrl: 'u' } }),
      }),
    },
    from: (table: string) => {
      if (table === 'booking_completion_tokens') {
        return chain({ data: TOKEN_ROW, error: null });
      }
      if (table === 'bookings') {
        return chain({
          data: { id: 'booking-1', trip: null, booking_pilgrims: BOOKING_PILGRIMS },
          error: null,
        });
      }
      if (table === 'pilgrims') {
        return pilgrimsTable();
      }
      return chain({ data: null, error: null });
    },
  }),
}));
vi.mock('@/lib/actions/branding', () => ({
  getOrganizationBranding: vi.fn(async () => ({ branding: {} })),
}));
vi.mock('@/lib/services/alerts/raise-org-alert', () => ({ raiseOrgAlert }));
vi.mock('@/lib/services/pilgrim/passport-update-link-service', () => ({
  sendPassportUpdateLink: vi.fn(),
}));
vi.mock('@/lib/email/passport-expiry', () => ({ sendBrandedPassportExpiryAlert: vi.fn() }));
vi.mock('@/lib/services/pilgrim/pilgrim-account-service', () => ({
  ensurePublicUser: vi.fn(),
  provisionPilgrimLogin: vi.fn(async () => ({ authUserId: 'auth-1', appId: 'rihlaah' })),
}));
vi.mock('@/lib/services/app-access/start-app-access', () => ({
  startAppAccess: vi.fn(),
  startAppAccessSafely,
}));

const COMPLETED = {
  data: [{ booking_id: 'booking-1', booking_number: 'B-1', pilgrims_processed: 1, version: 2 }],
  error: null,
};

function answerView(isPartial: boolean) {
  rpc.mockImplementation(async (name: string) =>
    name === 'rpc_booking_completion_view'
      ? { data: { is_partial: isPartial, booking_pilgrim_ids: ['bp-ilyas'] }, error: null }
      : COMPLETED,
  );
}

async function complete(ids: string[]) {
  const { processCompletion } = await import('@/lib/services/booking/booking-completion-service');
  return processCompletion({
    token: 'tok',
    pilgrims: ids.map((id) => ({
      booking_pilgrim_id: id,
      first_name: 'x',
      last_name: 'y',
      wheelchair_usage: true,
    })),
  } as unknown as Parameters<typeof processCompletion>[0]);
}

function alertedPilgrimIds(): unknown[] {
  return raiseOrgAlert.mock.calls.map(([, alert]) => alert.pilgrimId).filter(Boolean);
}

describe('post-completion steps', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storageMove.mockResolvedValue({ error: null });
    rpc.mockReset();
    startAppAccessSafely.mockResolvedValue(null);
  });

  it('partial token: only the token person is verified, alerted and has documents migrated', async () => {
    answerView(true);

    await complete(['bp-ilyas']);

    expect(verifiedPilgrimIds).toHaveBeenCalledWith(['pl-ilyas']);
    expect(alertedPilgrimIds()).toEqual(['pl-ilyas']);
    // The access rule itself decides who of the booking is ready (card #826).
    expect(startAppAccessSafely.mock.calls).toEqual([
      [{ organizationId: 'org-1', scope: { bookingId: 'booking-1' } }],
    ]);
    expect(storageMove).toHaveBeenCalledTimes(1);
  });

  it('full token: everyone is covered as before', async () => {
    answerView(false);

    await complete(['bp-main', 'bp-nadia', 'bp-ilyas']);

    expect(verifiedPilgrimIds).toHaveBeenCalledWith(['pl-main', 'pl-nadia', 'pl-ilyas']);
    expect(alertedPilgrimIds().sort()).toEqual(['pl-ilyas', 'pl-main', 'pl-nadia']);
    expect(storageMove).toHaveBeenCalledTimes(BOOKING_PILGRIMS.length);
  });
});

// Card #819: the completion is a visitor's, so the company's staff find the missing mail as an
// alert on their dashboard.
describe('an app without account pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rpc.mockReset();
    answerView(true);
  });

  const startedWithoutPages = (...pilgrimIds: string[]) => ({
    statuses: [],
    withoutAccountPages: new Set(pilgrimIds),
  });

  const mailAlerts = () =>
    raiseOrgAlert.mock.calls
      .map(([, alert]) => alert)
      .filter((alert) => alert.title === 'Geen activatiemail verstuurd');

  it('raises an alert for the pilgrim and tells the visitor nothing more', async () => {
    startAppAccessSafely.mockResolvedValue(startedWithoutPages('pl-ilyas', 'pl-elsewhere'));

    const result = await complete(['bp-ilyas']);

    expect(mailAlerts()).toEqual([
      expect.objectContaining({
        organizationId: 'org-1',
        bookingId: 'booking-1',
        pilgrimId: 'pl-ilyas',
        category: 'operational',
        message:
          "Er is geen activatiemail verstuurd aan ilyas Test: geen accountpagina's ingesteld voor deze app.",
      }),
    ]);
    expect(JSON.stringify(result)).not.toContain('accountpagina');
  });

  it('raises nothing when the mail went out', async () => {
    startAppAccessSafely.mockResolvedValue(startedWithoutPages());

    await complete(['bp-ilyas']);

    expect(mailAlerts()).toEqual([]);
  });
});
