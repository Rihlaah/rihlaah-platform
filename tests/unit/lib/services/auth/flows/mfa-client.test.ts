/* eslint-disable no-magic-numbers -- HTTP statuses are the test fixtures */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  cancelEnrollment,
  disableTwoFactor,
  generateRecoveryCodes,
  getTwoFactorStatus,
  startEnrollment,
  verifyEnrollment,
} from '@/lib/services/auth/flows/mfa-client';

const mfa = vi.hoisted(() => ({
  listFactors: vi.fn(),
  enroll: vi.fn(),
  challengeAndVerify: vi.fn(),
  unenroll: vi.fn(),
}));
const getSession = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/client', () => ({ supabase: { auth: { mfa, getSession } } }));

const fetchMock = vi.fn();
function answer(status: number, body: unknown) {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
}
function lastRequest() {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  return { url, body: JSON.parse(String(init.body)) };
}

const VERIFIED = { id: 'f1', factor_type: 'totp', status: 'verified' };
const PENDING = { id: 'f2', factor_type: 'totp', status: 'unverified' };

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co');
  getSession.mockResolvedValue({ data: { session: { access_token: 'jwt-1' } } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('getTwoFactorStatus', () => {
  it('is on when a verified totp factor exists', async () => {
    mfa.listFactors.mockResolvedValue({ data: { all: [PENDING, VERIFIED] }, error: null });
    expect(await getTwoFactorStatus()).toEqual({ enabled: true, factorId: 'f1' });
  });

  it('is off without one, and an unverified factor does not count', async () => {
    mfa.listFactors.mockResolvedValue({ data: { all: [PENDING] }, error: null });
    expect(await getTwoFactorStatus()).toEqual({ enabled: false, factorId: null });
  });

  it('is unknown (null) when GoTrue fails', async () => {
    mfa.listFactors.mockResolvedValue({ data: null, error: new Error('x') });
    expect(await getTwoFactorStatus()).toBeNull();
  });
});

describe('enrollment', () => {
  it('removes a half-finished factor first, then returns the QR and the key', async () => {
    mfa.listFactors.mockResolvedValue({ data: { all: [PENDING] }, error: null });
    mfa.unenroll.mockResolvedValue({ error: null });
    mfa.enroll.mockResolvedValue({
      data: { id: 'f3', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg/>', secret: 'ABCD EFGH' } },
      error: null,
    });
    const result = await startEnrollment();
    expect(mfa.unenroll).toHaveBeenCalledWith({ factorId: 'f2' });
    expect(mfa.enroll).toHaveBeenCalledWith(expect.objectContaining({ factorType: 'totp' }));
    expect(result).toEqual({
      ok: true,
      data: { factorId: 'f3', qrCode: 'data:image/svg+xml;utf-8,<svg/>', secret: 'ABCD EFGH' },
    });
  });

  it('gives a Dutch failure and never GoTrue text when enrolling fails', async () => {
    mfa.listFactors.mockResolvedValue({ data: { all: [] }, error: null });
    mfa.enroll.mockResolvedValue({ data: null, error: new Error('GoTrue internal') });
    const result = await startEnrollment();
    expect(result).toMatchObject({ ok: false });
    expect(JSON.stringify(result)).not.toContain('GoTrue');
  });

  it('verifies a code and reports a wrong code in one neutral line', async () => {
    mfa.challengeAndVerify.mockResolvedValueOnce({ data: {}, error: null });
    expect(await verifyEnrollment('f3', '123456')).toEqual({ ok: true, data: undefined });
    expect(mfa.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'f3', code: '123456' });
    mfa.challengeAndVerify.mockResolvedValueOnce({ data: null, error: new Error('Invalid TOTP') });
    expect(await verifyEnrollment('f3', '000000')).toMatchObject({
      ok: false,
      message: 'Deze code is onjuist of verlopen. Controleer de code en probeer het opnieuw.',
    });
  });

  it('cancels by unenrolling the pending factor', async () => {
    mfa.unenroll.mockResolvedValue({ error: null });
    await cancelEnrollment('f3');
    expect(mfa.unenroll).toHaveBeenCalledWith({ factorId: 'f3' });
  });
});

describe('recovery codes and turning off', () => {
  it('returns the ten codes from mfa-recovery-codes with the session', async () => {
    const codes = Array.from({ length: 10 }, (_, index) => `AAAA${index}-BBBB${index}`);
    answer(200, { success: true, recovery_codes: codes });
    expect(await generateRecoveryCodes()).toEqual({ ok: true, data: codes });
    expect(lastRequest().url).toContain('/functions/v1/mfa-recovery-codes');
  });

  it('asks to sign in with a code again when the session is not aal2', async () => {
    answer(403, { success: false, error_code: 'forbidden' });
    expect(await generateRecoveryCodes()).toMatchObject({
      ok: false,
      message: 'Log opnieuw in met je 2FA-code om nieuwe herstelcodes te maken.',
    });
  });

  it('rejects an answer without ten codes', async () => {
    answer(200, { success: true, recovery_codes: ['x'] });
    expect(await generateRecoveryCodes()).toMatchObject({ ok: false });
  });

  it('turns off with the password or with a code, never both', async () => {
    answer(200, { success: true });
    await disableTwoFactor({ password: 'geheim' });
    expect(lastRequest().body).toEqual({ password: 'geheim' });
    answer(200, { success: true });
    await disableTwoFactor({ mfaCode: '123456' });
    expect(lastRequest().body).toEqual({ mfa_code: '123456' });
    expect(lastRequest().url).toContain('/functions/v1/mfa-disable');
  });

  it('shows neutral lines for a wrong proof and for an admin login', async () => {
    answer(401, { success: false, error_code: 'reauth_failed' });
    expect(await disableTwoFactor({ password: 'x' })).toMatchObject({
      message: 'Het wachtwoord is onjuist.',
    });
    answer(401, { success: false, error_code: 'reauth_failed' });
    expect(await disableTwoFactor({ mfaCode: '000000' })).toMatchObject({
      message: 'De code is onjuist of verlopen.',
    });
    answer(403, { success: false, error_code: 'forbidden' });
    expect(await disableTwoFactor({ password: 'x' })).toMatchObject({
      message: 'Tweestapsverificatie is verplicht voor beheerders en kan niet worden uitgezet.',
    });
  });
});
