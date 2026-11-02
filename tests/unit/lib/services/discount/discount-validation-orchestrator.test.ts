import { beforeEach, describe, expect, it, vi } from 'vitest';

let rpcAnswer: { data: unknown; error: { message: string } | null };
const rpcMock = vi.fn(async (_procedure: string, _args: Record<string, unknown>) => rpcAnswer);

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc: rpcMock }) }));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));

async function validate(code = ' zomer10 ') {
  const { validateDiscountCode } =
    await import('@/lib/services/discount/discount-validation-orchestrator');
  return validateDiscountCode({
    code,
    organizationId: 'org-1',
    tripId: 'trip-1',
    totalAmount: 1500,
    paxCount: 1,
  });
}

beforeEach(() => {
  rpcMock.mockClear();
  rpcAnswer = {
    data: [{ discount_code_id: 'dc-1', discount_amount_cents: 15000, code: 'ZOMER10' }],
    error: null,
  };
});

describe('validateDiscountCode (card #297, "Toepassen" via fn_apply_discount_code)', () => {
  it('applies the amount the database function priced', async () => {
    const result = await validate();

    expect(result).toMatchObject({ success: true, discountAmount: 150, codeId: 'dc-1' });
    expect(result.message).toContain('Korting toegepast');
    expect(rpcMock).toHaveBeenCalledWith(
      'fn_apply_discount_code',
      expect.objectContaining({ p_code: 'zomer10', p_subtotal_cents: 150000 }),
    );
  });

  it.each([
    ['DISCOUNT_INVALID', 'Deze kortingscode is niet geldig.'],
    ['DISCOUNT_EXPIRED', 'Deze kortingscode is verlopen.'],
    ['DISCOUNT_EXHAUSTED', 'Deze kortingscode is niet meer beschikbaar.'],
  ])('shows the Dutch copy for %s', async (raised, message) => {
    rpcAnswer = { data: null, error: { message: raised } };

    expect(await validate()).toMatchObject({ success: false, message, refusal: raised });
  });

  it('refuses an empty code without calling the database', async () => {
    expect(await validate('   ')).toMatchObject({ success: false, refusal: 'DISCOUNT_INVALID' });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('answers a generic message on an infrastructure error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    rpcAnswer = { data: null, error: { message: 'connection reset' } };

    expect(await validate()).toEqual({
      success: false,
      message: 'Er is een fout opgetreden bij het valideren van de code.',
      discountAmount: 0,
    });
  });
});
