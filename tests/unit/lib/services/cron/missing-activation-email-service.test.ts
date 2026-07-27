import { beforeEach, describe, expect, it, vi } from 'vitest';

interface QueryResult {
  data: unknown[] | null;
  error: unknown;
}

function createQueryChain(getResult: () => QueryResult) {
  const chain = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    is: vi.fn(() => chain),
    contains: vi.fn(() => chain),
    in: vi.fn(() => chain),
    then: (onfulfilled: (value: QueryResult) => void, onrejected?: (reason: unknown) => void) =>
      Promise.resolve(getResult()).then(onfulfilled, onrejected),
  };
  return chain;
}

interface MockUserRow {
  id: string;
  email: string;
  organization_id: string;
}

function makeUser(id: string, email: string, organizationId = 'org-1'): MockUserRow {
  return { id, email, organization_id: organizationId };
}

let usersResult: QueryResult = { data: [], error: null };
let mailLogsResult: QueryResult = { data: [], error: null };

const usersChain = createQueryChain(() => usersResult);
const mailLogsChain = createQueryChain(() => mailLogsResult);

const fromMock = vi.fn((table: string) => {
  if (table === 'users') {
    return usersChain;
  }
  if (table === 'mail_logs') {
    return mailLogsChain;
  }
  throw new Error(`Unexpected table: ${table}`);
});

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock }),
}));

const sendActivationEmailForUserMock = vi.fn();

vi.mock('@/lib/services/cron/pilgrim-status-updater', () => ({
  sendActivationEmailForUser: (...args: [string, string]) =>
    sendActivationEmailForUserMock(...args),
}));

beforeEach(() => {
  usersResult = { data: [], error: null };
  mailLogsResult = { data: [], error: null };
  fromMock.mockClear();
  usersChain.select.mockClear();
  usersChain.eq.mockClear();
  usersChain.is.mockClear();
  usersChain.contains.mockClear();
  mailLogsChain.eq.mockClear();
  mailLogsChain.in.mockClear();
  sendActivationEmailForUserMock.mockReset();
});

describe('sendMissingActivationEmails', () => {
  it('skips users already present in mail_logs and sends the rest', async () => {
    usersResult = {
      data: [makeUser('u1', 'a@example.com'), makeUser('u2', 'b@example.com')],
      error: null,
    };
    mailLogsResult = { data: [{ recipient_email: 'a@example.com' }], error: null };
    sendActivationEmailForUserMock.mockResolvedValue('sent');

    const { sendMissingActivationEmails } =
      await import('@/lib/services/cron/missing-activation-email-service');
    const result = await sendMissingActivationEmails({ delayMs: 0 });

    expect(result).toEqual({ success: true, sent: 1, failed: 0, skipped: 1, remaining: 0 });
    expect(sendActivationEmailForUserMock).toHaveBeenCalledTimes(1);
    expect(sendActivationEmailForUserMock).toHaveBeenCalledWith('u2', 'org-1');
  });

  it('queries active, never-logged-in pilgrims only', async () => {
    usersResult = { data: [], error: null };

    const { sendMissingActivationEmails } =
      await import('@/lib/services/cron/missing-activation-email-service');
    await sendMissingActivationEmails({ delayMs: 0 });

    expect(fromMock).toHaveBeenCalledWith('users');
    expect(usersChain.eq).toHaveBeenCalledWith('status', 'active');
    expect(usersChain.is).toHaveBeenCalledWith('last_login', null);
    expect(usersChain.contains).toHaveBeenCalledWith('role', ['pilgrim']);
  });

  it('caps processing at 100 eligible users per run and reports the remainder', async () => {
    const MAX_EMAILS_PER_RUN = 100;
    const EXTRA_ELIGIBLE_USERS = 20;
    const totalEligibleUsers = MAX_EMAILS_PER_RUN + EXTRA_ELIGIBLE_USERS;

    const users = Array.from({ length: totalEligibleUsers }, (_, index) =>
      makeUser(`u${index}`, `p${index}@example.com`),
    );
    usersResult = { data: users, error: null };
    mailLogsResult = { data: [], error: null };
    sendActivationEmailForUserMock.mockResolvedValue('sent');

    const { sendMissingActivationEmails } =
      await import('@/lib/services/cron/missing-activation-email-service');
    const result = await sendMissingActivationEmails({ delayMs: 0 });

    expect(sendActivationEmailForUserMock).toHaveBeenCalledTimes(MAX_EMAILS_PER_RUN);
    expect(result.sent).toBe(MAX_EMAILS_PER_RUN);
    expect(result.remaining).toBe(EXTRA_ELIGIBLE_USERS);
  });

  it('counts a per-recipient failure without halting the run', async () => {
    usersResult = {
      data: [makeUser('u1', 'a@example.com'), makeUser('u2', 'b@example.com')],
      error: null,
    };
    mailLogsResult = { data: [], error: null };
    sendActivationEmailForUserMock
      .mockRejectedValueOnce(new Error('resend down'))
      .mockResolvedValueOnce('sent');

    const { sendMissingActivationEmails } =
      await import('@/lib/services/cron/missing-activation-email-service');
    const result = await sendMissingActivationEmails({ delayMs: 0 });

    expect(result.failed).toBe(1);
    expect(result.sent).toBe(1);
    expect(sendActivationEmailForUserMock).toHaveBeenCalledTimes(2);
  });
});
