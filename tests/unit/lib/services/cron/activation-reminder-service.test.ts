import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// ============================================
// Table-keyed, thenable Supabase query-builder mock.
//
// Every `.from(table)` call resolves to whatever `tableResults` holds for
// that table when awaited, regardless of which filter methods (`select`,
// `eq`, `in`, `is`, ...) are chained onto it -- the service under test never
// asserts on filter arguments, only on the final resolved rows.
// ============================================

type QueryResult = { data: unknown; error: unknown };

const tableResults = new Map<string, QueryResult>();

const eqFilters: unknown[][] = [];

function chainable(result: QueryResult, table: string): object {
  const proxy: object = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === 'then') {
          return (resolve: (value: QueryResult) => unknown) =>
            Promise.resolve(result).then(resolve);
        }
        return (...args: unknown[]) => {
          if (prop === 'eq') {
            eqFilters.push([table, ...args]);
          }
          return proxy;
        };
      },
    },
  );
  return proxy;
}

const fromMock = vi.fn((table: string) =>
  chainable(tableResults.get(table) ?? { data: [], error: null }, table),
);

const findAppOfLoginMock = vi.fn();
vi.mock('@/lib/repositories/login-app-repository', () => ({
  findAppOfLogin: findAppOfLoginMock,
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ from: fromMock }),
}));

const getOrganizationBrandingMock = vi.fn(async (_organizationId: string) => ({
  success: true,
  branding: { companyName: 'Rihlaah Test', companyEmail: 'info@rihlaah.com' },
}));

vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: (organizationId: string) => getOrganizationBrandingMock(organizationId),
}));

const sendBrandedActivationReminderMock = vi.fn(async (_params: unknown) => ({
  success: true,
  data: { id: 'email-1' },
}));

vi.mock('@/lib/email/activation-reminder', () => ({
  sendBrandedActivationReminder: (params: unknown) => sendBrandedActivationReminderMock(params),
}));

// ============================================
// Fixture builders
// ============================================

function computeTargetDateString(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().split('T')[0];
}

const FUTURE_TRIP_DATE = '2099-01-01';

beforeEach(() => {
  tableResults.clear();
  eqFilters.length = 0;
  fromMock.mockClear();
  getOrganizationBrandingMock.mockClear();
  sendBrandedActivationReminderMock.mockClear();
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://staging.app.rihlaah.com');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const STAGING_DEEP_LINK = 'com.rihlaah.app.staging://reset-callback/';

// ============================================
// Trigger 1 — 3 days after activation
// ============================================

describe('sendActivationReminders3DaysAfterActivation', () => {
  it('sends the mobile app deep link, not a web login URL', async () => {
    tableResults.set('mail_logs', {
      data: [{ recipient_email: 'never-logged-in@example.com' }],
      error: null,
    });
    tableResults.set('booking_pilgrims', {
      data: [
        {
          id: 'bp-1',
          first_name: 'Amina',
          last_name: 'Test',
          email: 'never-logged-in@example.com',
          pilgrim_id: 'pil-1',
          booking: {
            id: 'bk-1',
            organization_id: 'org-1',
            booking_status: 'confirmed',
            trip: { trip_name: 'Umrah Reis', start_date: FUTURE_TRIP_DATE },
          },
          pilgrim: { auth_user_id: 'auth-1' },
        },
      ],
      error: null,
    });
    tableResults.set('users', { data: [{ auth_user_id: 'auth-1' }], error: null });
    tableResults.set('activation_reminder_logs', { data: [], error: null });

    const { sendActivationReminders3DaysAfterActivation } =
      await import('@/lib/services/cron/activation-reminder-service');
    const result = await sendActivationReminders3DaysAfterActivation();

    expect(result).toEqual({ success: true, sent: 1, failed: 0, skipped: 0 });
    expect(sendBrandedActivationReminderMock).toHaveBeenCalledTimes(1);
    expect(sendBrandedActivationReminderMock).toHaveBeenCalledWith(
      expect.objectContaining({ loginLink: STAGING_DEEP_LINK }),
    );
    // Card #823: an account without app access is not told to log in.
    expect(eqFilters).toContainEqual(['users', 'status', 'active']);
  });

  it('links a platform login to the platform, from Rihlaah (card #819)', async () => {
    tableResults.set('mail_logs', {
      data: [{ recipient_email: 'never-logged-in@example.com' }],
      error: null,
    });
    tableResults.set('booking_pilgrims', {
      data: [
        {
          id: 'bp-1',
          first_name: 'Amina',
          last_name: 'Test',
          email: 'never-logged-in@example.com',
          pilgrim_id: 'pil-1',
          booking: {
            id: 'bk-1',
            organization_id: 'org-1',
            booking_status: 'confirmed',
            trip: { trip_name: 'Umrah Reis', start_date: FUTURE_TRIP_DATE },
          },
          pilgrim: { auth_user_id: 'auth-1' },
        },
      ],
      error: null,
    });
    tableResults.set('users', {
      data: [{ auth_user_id: 'auth-1', role: ['organizer', 'pilgrim'] }],
      error: null,
    });
    tableResults.set('activation_reminder_logs', { data: [], error: null });

    const { sendActivationReminders3DaysAfterActivation } =
      await import('@/lib/services/cron/activation-reminder-service');
    const result = await sendActivationReminders3DaysAfterActivation();

    expect(result).toEqual({ success: true, sent: 1, failed: 0, skipped: 0 });
    expect(sendBrandedActivationReminderMock).toHaveBeenCalledTimes(1);
    expect(sendBrandedActivationReminderMock).toHaveBeenCalledWith(
      expect.objectContaining({
        loginLink: 'https://staging.app.rihlaah.com/login',
        platformLogin: true,
      }),
    );
  });
});

// ============================================
// Triggers 2 & 3 — N days before trip
// ============================================

describe('sendActivationReminders2DaysBeforeTrip', () => {
  it('sends the mobile app deep link, not a web login URL', async () => {
    tableResults.set('bookings', {
      data: [
        {
          id: 'bk-2',
          organization_id: 'org-2',
          trip: { trip_name: 'Hajj Reis', start_date: computeTargetDateString(2) },
          booking_pilgrims: [
            {
              id: 'bp-2',
              first_name: 'Bilal',
              last_name: 'Test',
              email: 'never-logged-in-2@example.com',
              pilgrim_id: 'pil-2',
              pilgrim: { auth_user_id: 'auth-2' },
            },
          ],
        },
      ],
      error: null,
    });
    tableResults.set('users', { data: [{ auth_user_id: 'auth-2' }], error: null });
    tableResults.set('activation_reminder_logs', { data: [], error: null });

    const { sendActivationReminders2DaysBeforeTrip } =
      await import('@/lib/services/cron/activation-reminder-service');
    const result = await sendActivationReminders2DaysBeforeTrip();

    expect(result).toEqual({ success: true, sent: 1, failed: 0, skipped: 0 });
    expect(sendBrandedActivationReminderMock).toHaveBeenCalledTimes(1);
    expect(sendBrandedActivationReminderMock).toHaveBeenCalledWith(
      expect.objectContaining({ loginLink: STAGING_DEEP_LINK }),
    );
  });
});

describe('sendActivationReminders1DayBeforeTrip', () => {
  it('sends the mobile app deep link, not a web login URL', async () => {
    tableResults.set('bookings', {
      data: [
        {
          id: 'bk-3',
          organization_id: 'org-3',
          trip: { trip_name: 'Hajj Reis', start_date: computeTargetDateString(1) },
          booking_pilgrims: [
            {
              id: 'bp-3',
              first_name: 'Yusuf',
              last_name: 'Test',
              email: 'never-logged-in-3@example.com',
              pilgrim_id: 'pil-3',
              pilgrim: { auth_user_id: 'auth-3' },
            },
          ],
        },
      ],
      error: null,
    });
    tableResults.set('users', { data: [{ auth_user_id: 'auth-3' }], error: null });
    tableResults.set('activation_reminder_logs', { data: [], error: null });

    const { sendActivationReminders1DayBeforeTrip } =
      await import('@/lib/services/cron/activation-reminder-service');
    const result = await sendActivationReminders1DayBeforeTrip();

    expect(result).toEqual({ success: true, sent: 1, failed: 0, skipped: 0 });
    expect(sendBrandedActivationReminderMock).toHaveBeenCalledTimes(1);
    expect(sendBrandedActivationReminderMock).toHaveBeenCalledWith(
      expect.objectContaining({ loginLink: STAGING_DEEP_LINK }),
    );
  });
});

describe('reminder of an app login before the backend has account pages', () => {
  it('is sent as before, with the app deep link', async () => {
    findAppOfLoginMock.mockResolvedValue(null);
    tableResults.set('bookings', {
      data: [
        {
          id: 'bk-4',
          organization_id: 'org-4',
          trip: { trip_name: 'Umrah', start_date: computeTargetDateString(1) },
          booking_pilgrims: [
            {
              id: 'bp-4',
              first_name: 'Samira',
              last_name: 'Test',
              email: 'app-login@example.com',
              pilgrim_id: 'pil-4',
              pilgrim: { auth_user_id: 'auth-4' },
            },
          ],
        },
      ],
      error: null,
    });
    tableResults.set('users', {
      data: [{ auth_user_id: 'auth-4', login_app_id: 'demotravel' }],
      error: null,
    });
    tableResults.set('activation_reminder_logs', { data: [], error: null });

    const { sendActivationReminders1DayBeforeTrip } =
      await import('@/lib/services/cron/activation-reminder-service');
    const result = await sendActivationReminders1DayBeforeTrip();

    expect(result).toEqual({ success: true, sent: 1, failed: 0, skipped: 0 });
    expect(findAppOfLoginMock).toHaveBeenCalledWith('auth-4');
    expect(sendBrandedActivationReminderMock).toHaveBeenCalledWith(
      expect.objectContaining({ loginLink: STAGING_DEEP_LINK }),
    );
    expect(sendBrandedActivationReminderMock.mock.calls[0][0]).not.toHaveProperty('app');
  });
});
