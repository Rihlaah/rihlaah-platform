import { beforeEach, describe, expect, it, vi } from 'vitest';

interface TerminalResult {
  data: unknown;
  error: unknown;
}

function buildChain(terminal: { single?: TerminalResult; maybeSingle?: TerminalResult }) {
  const defaultResult: TerminalResult = { data: null, error: null };
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    order: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    single: vi.fn(async () => terminal.single ?? defaultResult),
    maybeSingle: vi.fn(async () => terminal.maybeSingle ?? defaultResult),
  };
  return chain;
}

const USER_ROW: TerminalResult = {
  data: { email: 'pilgrim@example.com', first_name: 'Amina', auth_user_id: 'auth-1' },
  error: null,
};
const PILGRIM_ROW: TerminalResult = { data: { id: 'pilgrim-row-1' }, error: null };
const NO_TRIP_ROW: TerminalResult = { data: null, error: null };

let mailLogsRow: TerminalResult = { data: null, error: null };

const fromMock = vi.fn((table: string) => {
  switch (table) {
    case 'users':
      return buildChain({ single: USER_ROW });
    case 'mail_logs':
      return buildChain({ maybeSingle: mailLogsRow });
    case 'pilgrims':
      return buildChain({ single: PILGRIM_ROW });
    case 'trip_pilgrims':
      return buildChain({ maybeSingle: NO_TRIP_ROW });
    default:
      throw new Error(`Unexpected table: ${table}`);
  }
});

const generateLinkMock = vi.fn(async () => ({
  data: { properties: { action_link: 'https://app.test/reset-password?token=abc' } },
  error: null,
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: fromMock,
    auth: { admin: { generateLink: generateLinkMock } },
  }),
}));

const getOrganizationBrandingMock = vi.fn(async () => ({
  success: true,
  branding: {
    logoUrl: '',
    headerBackgroundColor: '#000000',
    buttonColor: '#000000',
    companyName: 'Test Org',
    companyEmail: 'org@test.com',
    companyPhone: '',
  },
}));

vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: () => getOrganizationBrandingMock(),
}));

const sendBrandedActivationEmailMock = vi.fn(async (_params: unknown) => ({
  success: true,
  data: {},
}));

vi.mock('@/lib/email', () => ({
  sendBrandedActivationEmail: (params: unknown) => sendBrandedActivationEmailMock(params),
}));

beforeEach(() => {
  mailLogsRow = { data: null, error: null };
  fromMock.mockClear();
  generateLinkMock.mockClear();
  getOrganizationBrandingMock.mockClear();
  sendBrandedActivationEmailMock.mockClear();
});

describe('sendActivationEmailForUser', () => {
  it('skips sending when mail_logs already has an account_activation row for the email', async () => {
    mailLogsRow = { data: { id: 'log-1' }, error: null };

    const { sendActivationEmailForUser } =
      await import('@/lib/services/cron/pilgrim-status-updater');
    const outcome = await sendActivationEmailForUser('user-1', 'org-1');

    expect(outcome).toBe('skipped');
    expect(sendBrandedActivationEmailMock).not.toHaveBeenCalled();
  });

  it('sends the activation email when no prior mail_logs row exists for the email', async () => {
    mailLogsRow = { data: null, error: null };

    const { sendActivationEmailForUser } =
      await import('@/lib/services/cron/pilgrim-status-updater');
    const outcome = await sendActivationEmailForUser('user-1', 'org-1');

    expect(outcome).toBe('sent');
    expect(sendBrandedActivationEmailMock).toHaveBeenCalledTimes(1);
    expect(sendBrandedActivationEmailMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'pilgrim@example.com' }),
    );
  });
});
