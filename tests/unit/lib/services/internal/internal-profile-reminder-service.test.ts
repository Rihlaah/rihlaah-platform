// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from '../../../../api/sites/fake-site-db';

// The reminder mail makes its own link from the token: the page can be on the client's website.

const mocks = vi.hoisted(() => ({ db: null as FakeDb | null, send: vi.fn() }));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => {
    const client = fakeSupabaseClient(mocks.db!);
    const withSingle = (builder: Record<string, unknown>): Record<string, unknown> => ({
      ...builder,
      select: (columns: string) =>
        withSingle((builder.select as (value: string) => Record<string, unknown>)(columns)),
      eq: (column: string, value: unknown) =>
        withSingle(
          (builder.eq as (name: string, value: unknown) => Record<string, unknown>)(column, value),
        ),
      single: builder.maybeSingle,
    });
    return { from: (table: string) => withSingle(client.from(table)) };
  },
}));
vi.mock('@/lib/email', () => ({ sendBrandedProfileReminder: mocks.send }));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));
vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: vi.fn().mockResolvedValue({ branding: {} }),
}));

const { sendProfileReminder } =
  await import('@/lib/services/internal/internal-profile-reminder-service');

const input = {
  tokenId: 'ct-1',
  customerEmail: 'booker@example.test',
  customerName: 'Amina',
  bookingNumber: 'B-1',
  expiresInHours: 24,
  organizationId: 'org-1',
};

function seed(sites: Record<string, unknown>[]) {
  mocks.db = createFakeDb({
    sites,
    booking_completion_tokens: [{ id: 'ct-1', booking_id: 'b-1', token: 'secret' }],
    bookings: [{ id: 'b-1', organization_id: 'org-1' }],
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  mocks.send.mockResolvedValue({ success: true });
});

describe('sendProfileReminder', () => {
  it('links our page with the token of the reminder', async () => {
    seed([]);
    await sendProfileReminder(input);
    expect(mocks.send.mock.calls[0][0].completionLink).toMatch(
      /\/booking\/complete-profile\?token=secret$/,
    );
  });

  it("links the website's own page when the organization has one", async () => {
    seed([
      {
        organization_id: 'org-1',
        status: 'active',
        integration_mode: 'api',
        complete_profile_url: 'https://reizen.test/gegevens',
      },
    ]);
    await sendProfileReminder(input);
    expect(mocks.send.mock.calls[0][0].completionLink).toBe(
      'https://reizen.test/gegevens?token=secret',
    );
  });

  it('refuses a token of another organization and sends nothing', async () => {
    seed([]);
    await expect(sendProfileReminder({ ...input, organizationId: 'org-2' })).rejects.toThrow(
      'Booking not found',
    );
    expect(mocks.send).not.toHaveBeenCalled();
  });
});
