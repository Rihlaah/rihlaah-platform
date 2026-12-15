import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import TwoFactorSection from '@/components/auth/two-factor/TwoFactorSection';

import { intlWrapper } from '../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const api = vi.hoisted(() => ({
  getTwoFactorStatus: vi.fn(),
  startEnrollment: vi.fn(),
  verifyEnrollment: vi.fn(),
  cancelEnrollment: vi.fn(),
  generateRecoveryCodes: vi.fn(),
  disableTwoFactor: vi.fn(),
}));
vi.mock('@/lib/services/auth/flows/mfa-client', () => api);

const OFF = { enabled: false, factorId: null };
const ON = { enabled: true, factorId: 'f1' };
const OK = { ok: true, data: undefined };
const ENROLLMENT = {
  ok: true,
  data: { factorId: 'f9', qrCode: 'data:image/svg+xml;utf-8,<svg/>', secret: 'ABCD EFGH IJKL' },
};
const CODES = Array.from({ length: 10 }, (_, index) => `CODE${index}-ABCD${index}`);

function section() {
  return screen.getByRole('region', { name: 'Tweestapsverificatie' });
}

async function openEnrollment() {
  render(<TwoFactorSection />, { wrapper });
  await userEvent.click(
    await screen.findByRole('button', { name: 'Tweestapsverificatie aanzetten' }),
  );
  await screen.findByLabelText('Code uit je authenticator-app');
}

beforeEach(() => {
  vi.clearAllMocks();
  api.getTwoFactorStatus.mockResolvedValue(OFF);
  api.startEnrollment.mockResolvedValue(ENROLLMENT);
  api.verifyEnrollment.mockResolvedValue(OK);
  api.generateRecoveryCodes.mockResolvedValue({ ok: true, data: CODES });
  api.disableTwoFactor.mockResolvedValue(OK);
});

describe('turning 2FA on', () => {
  it('shows the QR code, the manual key and the plain session warning', async () => {
    await openEnrollment();
    expect(within(section()).getByAltText('QR-code voor je authenticator-app')).toHaveAttribute(
      'src',
      ENROLLMENT.data.qrCode,
    );
    expect(within(section()).getByText('ABCD EFGH IJKL')).toBeVisible();
    expect(section()).toHaveTextContent('word je daar uitgelogd en moet je opnieuw inloggen');
  });

  it('verifies the code, then shows ten recovery codes once', async () => {
    await openEnrollment();
    await userEvent.type(screen.getByLabelText('Code uit je authenticator-app'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Bevestigen' }));

    expect(await screen.findByText(CODES[0])).toBeVisible();
    expect(api.verifyEnrollment).toHaveBeenCalledWith('f9', '123456');
    expect(api.generateRecoveryCodes).toHaveBeenCalledTimes(1);
    expect(screen.getAllByTestId('recovery-code')).toHaveLength(10);
  });

  it('keeps Klaar disabled until the codes are confirmed as saved, then forgets them', async () => {
    await openEnrollment();
    await userEvent.type(screen.getByLabelText('Code uit je authenticator-app'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Bevestigen' }));
    await screen.findByText(CODES[0]);

    const done = screen.getByRole('button', { name: 'Klaar' });
    expect(done).toBeDisabled();
    await userEvent.click(screen.getByLabelText('Ik heb mijn herstelcodes bewaard'));
    api.getTwoFactorStatus.mockResolvedValue(ON);
    await userEvent.click(done);

    expect(await screen.findByText('Tweestapsverificatie staat aan.')).toBeVisible();
    expect(screen.queryByText(CODES[0])).toBeNull();
  });

  it('shows a neutral line for a wrong code and stays on the code step', async () => {
    api.verifyEnrollment.mockResolvedValue({
      ok: false,
      errorCode: 'mfa_code_invalid',
      message: 'Deze code is onjuist of verlopen. Controleer de code en probeer het opnieuw.',
    });
    await openEnrollment();
    await userEvent.type(screen.getByLabelText('Code uit je authenticator-app'), '000000');
    await userEvent.click(screen.getByRole('button', { name: 'Bevestigen' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Deze code is onjuist of verlopen.');
    expect(api.generateRecoveryCodes).not.toHaveBeenCalled();
  });

  it('cancels the enrollment and removes the pending factor', async () => {
    await openEnrollment();
    await userEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
    expect(api.cancelEnrollment).toHaveBeenCalledWith('f9');
    expect(
      await screen.findByRole('button', { name: 'Tweestapsverificatie aanzetten' }),
    ).toBeVisible();
  });

  it('copies the codes and downloads them as a text file', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const createObjectURL = vi.fn().mockReturnValue('blob:codes');
    Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await openEnrollment();
    await userEvent.type(screen.getByLabelText('Code uit je authenticator-app'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Bevestigen' }));
    await screen.findByText(CODES[0]);

    await userEvent.click(screen.getByRole('button', { name: 'Kopiëren' }));
    expect(writeText).toHaveBeenCalledWith(CODES.join('\n'));
    await userEvent.click(screen.getByRole('button', { name: 'Downloaden' }));
    expect(createObjectURL).toHaveBeenCalled();
  });

  it('offers a retry when the codes could not be made after a good code', async () => {
    api.generateRecoveryCodes.mockResolvedValueOnce({
      ok: false,
      errorCode: 'internal_error',
      message: 'Er is iets misgegaan. Probeer het later opnieuw.',
    });
    await openEnrollment();
    await userEvent.type(screen.getByLabelText('Code uit je authenticator-app'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Bevestigen' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Er is iets misgegaan.');
    await userEvent.click(screen.getByRole('button', { name: 'Herstelcodes opnieuw maken' }));
    expect(await screen.findByText(CODES[0])).toBeVisible();
  });
});

describe('with 2FA on', () => {
  beforeEach(() => {
    api.getTwoFactorStatus.mockResolvedValue(ON);
  });

  it('makes new recovery codes', async () => {
    render(<TwoFactorSection />, { wrapper });
    await userEvent.click(await screen.findByRole('button', { name: 'Nieuwe herstelcodes maken' }));
    expect(await screen.findByText(CODES[0])).toBeVisible();
  });

  it('turns off with the password and says so', async () => {
    render(<TwoFactorSection />, { wrapper });
    await userEvent.click(await screen.findByRole('button', { name: 'Uitzetten' }));
    await userEvent.type(screen.getByLabelText('Je wachtwoord'), 'geheim-wachtwoord');
    api.getTwoFactorStatus.mockResolvedValue(OFF);
    await userEvent.click(screen.getByRole('button', { name: 'Tweestapsverificatie uitzetten' }));

    expect(api.disableTwoFactor).toHaveBeenCalledWith({ password: 'geheim-wachtwoord' });
    expect(await screen.findByText('Tweestapsverificatie is uitgezet.')).toBeVisible();
  });

  it('turns off with a code', async () => {
    render(<TwoFactorSection />, { wrapper });
    await userEvent.click(await screen.findByRole('button', { name: 'Uitzetten' }));
    await userEvent.click(screen.getByRole('button', { name: 'Gebruik een 2FA-code' }));
    await userEvent.type(screen.getByLabelText('2FA-code'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Tweestapsverificatie uitzetten' }));
    expect(api.disableTwoFactor).toHaveBeenCalledWith({ mfaCode: '123456' });
  });

  it('shows the neutral line when the proof is wrong and stays on', async () => {
    api.disableTwoFactor.mockResolvedValue({
      ok: false,
      errorCode: 'reauth_failed',
      message: 'Het wachtwoord is onjuist.',
    });
    render(<TwoFactorSection />, { wrapper });
    await userEvent.click(await screen.findByRole('button', { name: 'Uitzetten' }));
    await userEvent.type(screen.getByLabelText('Je wachtwoord'), 'fout');
    await userEvent.click(screen.getByRole('button', { name: 'Tweestapsverificatie uitzetten' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Het wachtwoord is onjuist.');
  });
});

describe('a failed regeneration', () => {
  it('can be closed again when the session is not aal2', async () => {
    api.getTwoFactorStatus.mockResolvedValue(ON);
    api.generateRecoveryCodes.mockResolvedValue({
      ok: false,
      errorCode: 'forbidden',
      message: 'Log opnieuw in met je 2FA-code om nieuwe herstelcodes te maken.',
    });
    render(<TwoFactorSection />, { wrapper });
    await userEvent.click(await screen.findByRole('button', { name: 'Nieuwe herstelcodes maken' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Log opnieuw in met je 2FA-code');
    await userEvent.click(screen.getByRole('button', { name: 'Sluiten' }));
    expect(await screen.findByText('Tweestapsverificatie staat aan.')).toBeVisible();
  });
});

describe('when the status is unknown', () => {
  it('shows nothing the user could press by mistake', async () => {
    api.getTwoFactorStatus.mockResolvedValue(null);
    render(<TwoFactorSection />, { wrapper });
    expect(
      await screen.findByText('De status van tweestapsverificatie kon niet worden geladen.'),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Tweestapsverificatie aanzetten' })).toBeNull();
  });
});
