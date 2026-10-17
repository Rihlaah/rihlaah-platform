import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { upsertDiscountCode } from '@/lib/services/discount/discount-code-upsert';

import type { DiscountCodeFormData } from '@/lib/types';

const insertMock = vi.fn();

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));
vi.mock('@/lib/services/discount/organizer-auth', () => ({
  getAuthenticatedOrganizer: vi.fn().mockResolvedValue({ id: 'organizer-1' }),
  canAccessOrganization: vi.fn().mockReturnValue(true),
}));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      insert: (row: unknown) => {
        insertMock(row);
        return { select: () => ({ single: () => insertMock.mock.results[0]?.value }) };
      },
    }),
  }),
}));

const formData = {
  code: 'ZOMER',
  value: 10,
  discount_type: 'percentage',
  discount_scope: 'total',
  applies_to_all_trips: true,
  starts_at: null,
  expires_at: null,
} as unknown as DiscountCodeFormData;

describe('upsertDiscountCode starts_at default', () => {
  beforeEach(() => {
    insertMock.mockReset();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-17T10:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('defaults an empty Startdatum to today', async () => {
    insertMock.mockReturnValue({ data: { id: 'code-1' }, error: null });
    await upsertDiscountCode({ data: formData, organizationId: 'org-1' });
    expect(insertMock.mock.calls[0][0]).toMatchObject({ starts_at: '2026-10-17' });
  });

  it('keeps an explicit Startdatum', async () => {
    insertMock.mockReturnValue({ data: { id: 'code-1' }, error: null });
    await upsertDiscountCode({
      data: { ...formData, starts_at: '2026-11-01' },
      organizationId: 'org-1',
    });
    expect(insertMock.mock.calls[0][0]).toMatchObject({ starts_at: '2026-11-01' });
  });
});

describe('upsertDiscountCode database errors', () => {
  beforeEach(() => insertMock.mockReset());

  it('never exposes a raw database error to the organiser', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    insertMock.mockReturnValue({
      data: null,
      error: { code: '23502', message: 'null value in column "x" violates not-null constraint' },
    });
    const result = await upsertDiscountCode({ data: formData, organizationId: 'org-1' });
    expect(result).toEqual({
      success: false,
      error: 'Kortingscode opslaan is mislukt. Probeer het opnieuw.',
    });
  });
});
