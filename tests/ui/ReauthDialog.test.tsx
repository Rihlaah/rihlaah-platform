import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import ReauthDialog from '@/components/modals/ReauthDialog';

import { intlWrapper } from '../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

function renderModal(overrides: Partial<React.ComponentProps<typeof ReauthDialog>> = {}) {
  const props = {
    isOpen: true,
    isVerifying: false,
    errorMessage: null,
    onSubmit: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  return { props, ...render(<ReauthDialog {...props} />, { wrapper }) };
}

describe('ReauthDialog', () => {
  it('asks the user to confirm their identity when open', () => {
    renderModal();
    expect(screen.getByText('Bevestig je identiteit')).toBeInTheDocument();
    expect(
      screen.getByText('Voer je wachtwoord in om dit document te bekijken.'),
    ).toBeInTheDocument();
  });

  it('uses download wording when the action is download', async () => {
    const { props } = renderModal({ action: 'download' });
    expect(
      screen.getByText('Voer je wachtwoord in om dit document te downloaden.'),
    ).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Wachtwoord'), 'hunter2');
    await userEvent.click(screen.getByRole('button', { name: 'Downloaden' }));
    expect(props.onSubmit).toHaveBeenCalledWith('hunter2');
  });

  it('states that the password is valid for 60 minutes', () => {
    renderModal();
    expect(
      screen.getByText('Je blijft daarna 60 minuten ingelogd voor paspoorten en visa.'),
    ).toBeInTheDocument();
  });

  it('renders nothing when closed', () => {
    renderModal({ isOpen: false });
    expect(screen.queryByText('Bevestig je identiteit')).not.toBeInTheDocument();
  });

  it('masks the password input', () => {
    renderModal();
    expect(screen.getByLabelText('Wachtwoord')).toHaveAttribute('type', 'password');
  });

  it('submits the typed password', async () => {
    const { props } = renderModal();
    await userEvent.type(screen.getByLabelText('Wachtwoord'), 'hunter2');
    await userEvent.click(screen.getByRole('button', { name: 'Bekijken' }));
    expect(props.onSubmit).toHaveBeenCalledWith('hunter2');
  });

  it('keeps the modal open and shows the retry message on a wrong password', () => {
    renderModal({ errorMessage: 'Onjuist wachtwoord. Probeer het opnieuw.' });
    expect(screen.getByText('Onjuist wachtwoord. Probeer het opnieuw.')).toBeInTheDocument();
    expect(screen.getByLabelText('Wachtwoord')).toBeInTheDocument();
  });

  it('clears the password field once the modal has been closed', async () => {
    const { rerender, props } = renderModal();
    await userEvent.type(screen.getByLabelText('Wachtwoord'), 'hunter2');

    rerender(<ReauthDialog {...props} isOpen={false} />);
    rerender(<ReauthDialog {...props} isOpen />);

    expect(screen.getByLabelText('Wachtwoord')).toHaveValue('');
  });

  it('closes without submitting when cancelled', async () => {
    const { props } = renderModal();
    await userEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
    expect(props.onClose).toHaveBeenCalled();
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('asks for the own password before a login e-mail change, without the document notice', async () => {
    const { props } = renderModal({ action: 'change-email' });
    expect(
      screen.getByText('Voer je eigen wachtwoord in om het inlog-e-mailadres te wijzigen.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByText('Je blijft daarna 60 minuten ingelogd voor paspoorten en visa.'),
    ).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Wachtwoord'), 'hunter2');
    await userEvent.click(screen.getByRole('button', { name: 'E-mailadres wijzigen' }));
    expect(props.onSubmit).toHaveBeenCalledWith('hunter2');
  });
});
