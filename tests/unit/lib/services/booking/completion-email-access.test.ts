import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTwoLoginDb, type TwoLoginDb } from '../../../../stubs/two-login-db';

// Card #818: the server action behind "mail opnieuw versturen" is reachable by anyone, and its
// answer names the main booker's address.

process.env.RESEND_API_KEY = 'test-key';

const ORG = 'org-a';
const LOGIN = 'login-1';
const EMAIL = 'main@example.test';
const NOT_FOUND = { success: false, message: 'Boeking niet gevonden' };

const state = vi.hoisted(() => ({ db: null as unknown, login: null as { id: string } | null }));
const db = () => state.db as TwoLoginDb;
const sendMail = vi.hoisted(() => vi.fn(async () => ({ success: true })));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => db().client }));
vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.login }, error: null }) },
    rpc: async () => ({ data: null, error: null }),
  }),
}));
vi.mock('@/lib/services/internal/internal-booking-confirmation-service', () => ({
  sendBookingConfirmation: sendMail,
}));

const { resendBookingCompletionEmail } =
  await import('@/lib/services/booking/completion-email-service');

function seedCaller(organizationId: string, role: string[], status = 'active') {
  db().tables.users = [
    {
      id: 'row-1',
      auth_user_id: LOGIN,
      organization_id: organizationId,
      role,
      status,
      login_app_id: null,
    },
  ];
}

beforeEach(() => {
  state.db = createTwoLoginDb({ [ORG]: null, 'org-b': null });
  state.login = { id: LOGIN };
  sendMail.mockClear();
  db().tables.bookings = [
    {
      id: 'b-1',
      booking_number: 'B-1',
      organization_id: ORG,
      booking_pilgrims: [
        { id: 'bp-1', first_name: 'Ali', last_name: 'T', email: EMAIL, type: 'main' },
      ],
    },
  ];
});

describe('resendBookingCompletionEmail access', () => {
  it('refuses a visitor without a session', async () => {
    state.login = null;

    expect(await resendBookingCompletionEmail('b-1')).toEqual(NOT_FOUND);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it.each([
    ['an organizer of another company', 'org-b', ['organizer'], 'active'],
    ['a marketer', ORG, ['marketer'], 'active'],
    ['a pilgrim', ORG, ['pilgrim'], 'active'],
    ['a blocked organizer', ORG, ['organizer'], 'inactive'],
  ])('answers %s like an unknown booking', async (_who, organizationId, role, status) => {
    seedCaller(organizationId, role, status);

    expect(await resendBookingCompletionEmail('b-1')).toEqual(NOT_FOUND);
    expect(await resendBookingCompletionEmail('unknown')).toEqual(NOT_FOUND);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('sends the mail for an organizer of the company', async () => {
    seedCaller(ORG, ['organizer']);

    expect(await resendBookingCompletionEmail('b-1')).toMatchObject({ success: true });
    expect(sendMail).toHaveBeenCalledTimes(1);
  });
});
