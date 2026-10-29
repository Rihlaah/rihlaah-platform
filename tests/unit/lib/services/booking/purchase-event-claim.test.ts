import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc }) }));

const { claimPurchaseEventIfDue, isPurchaseEventDue } =
  await import('@/lib/services/booking/purchase-event-claim');

beforeEach(() => {
  rpc.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('purchase event rule (card #480)', () => {
  it('is due for a paid booking and for a cash booking at creation', () => {
    expect(isPurchaseEventDue('paid')).toBe(true);
    expect(isPurchaseEventDue('cash_received')).toBe(true);
  });

  it('is not due while an online payment is still processing or cancelled', () => {
    expect(isPurchaseEventDue('processing')).toBe(false);
    expect(isPurchaseEventDue('cancelled')).toBe(false);
  });

  it('does not claim for a processing booking', async () => {
    await expect(claimPurchaseEventIfDue('bk-1', 'processing')).resolves.toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('sends only when the RPC grants the claim', async () => {
    rpc.mockResolvedValueOnce({ data: true, error: null });
    rpc.mockResolvedValueOnce({ data: false, error: null });

    await expect(claimPurchaseEventIfDue('bk-1', 'paid')).resolves.toBe(true);
    await expect(claimPurchaseEventIfDue('bk-1', 'paid')).resolves.toBe(false);
    expect(rpc).toHaveBeenCalledWith('rpc_claim_purchase_event', { p_booking_id: 'bk-1' });
  });

  it('does not send when the RPC does not exist yet', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'not found' } });

    await expect(claimPurchaseEventIfDue('bk-1', 'paid')).resolves.toBe(false);
    expect(console.warn).toHaveBeenCalled();
  });
});
