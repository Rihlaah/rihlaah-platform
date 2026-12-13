import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { RecoveryCodeUsedNotice, SecondFactorForm } from '@/app/(auth)/login/SecondFactorForm';

function renderForm(overrides: Partial<React.ComponentProps<typeof SecondFactorForm>> = {}) {
  const props = {
    kind: 'code' as const,
    code: '',
    error: '',
    loading: false,
    onCodeChange: vi.fn(),
    onSubmit: vi.fn((event: React.FormEvent) => event.preventDefault()),
    onSwitch: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
  render(<SecondFactorForm {...props} />);
  return props;
}

describe('SecondFactorForm', () => {
  it('asks for the 6-digit code with a numeric one-time-code field', () => {
    renderForm();
    const field = screen.getByLabelText('Code uit je authenticator-app');
    expect(field).toHaveAttribute('autocomplete', 'one-time-code');
    expect(field).toHaveAttribute('inputmode', 'numeric');
  });

  it('keeps Inloggen disabled until the code is complete', () => {
    renderForm({ code: '12345' });
    expect(screen.getByRole('button', { name: 'Inloggen' })).toBeDisabled();
  });

  it('submits a complete code', async () => {
    const props = renderForm({ code: '123456' });
    await userEvent.click(screen.getByRole('button', { name: 'Inloggen' }));
    expect(props.onSubmit).toHaveBeenCalled();
  });

  it('reports typing, the recovery switch and going back', async () => {
    const props = renderForm();
    await userEvent.type(screen.getByLabelText('Code uit je authenticator-app'), '1');
    expect(props.onCodeChange).toHaveBeenCalledWith('1');
    await userEvent.click(screen.getByRole('button', { name: 'Gebruik een herstelcode' }));
    expect(props.onSwitch).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Terug naar inloggen' }));
    expect(props.onCancel).toHaveBeenCalled();
  });

  it('asks for a recovery code and offers the way back to the app code', () => {
    renderForm({ kind: 'recovery' });
    expect(screen.getByLabelText('Herstelcode')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gebruik de code uit je app' })).toBeInTheDocument();
  });

  it('shows an error as an alert', () => {
    renderForm({ error: 'Deze code is onjuist of verlopen.' });
    expect(screen.getByRole('alert')).toHaveTextContent('Deze code is onjuist of verlopen.');
  });
});

describe('RecoveryCodeUsedNotice', () => {
  it('says 2FA is off, that it can be set up again, and continues on the button', async () => {
    const onContinue = vi.fn();
    render(<RecoveryCodeUsedNotice onContinue={onContinue} loading={false} />);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Tweestapsverificatie is nu uitgezet voor je account',
    );
    expect(screen.getByRole('status')).toHaveTextContent('Mijn profiel');
    await userEvent.click(screen.getByRole('button', { name: 'Doorgaan' }));
    expect(onContinue).toHaveBeenCalled();
  });
});
