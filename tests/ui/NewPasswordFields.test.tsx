import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import NewPasswordFields from '@/components/forms/NewPasswordFields';

const STRONG = 'Paarse olifanten dansen op het dak';

function lastValue(onChange: ReturnType<typeof vi.fn>) {
  return onChange.mock.calls.at(-1)?.[0] as { password: string; valid: boolean };
}

async function typeBoth(password: string, confirmation = password) {
  await userEvent.type(screen.getByLabelText('Nieuw wachtwoord'), password);
  await userEvent.type(screen.getByLabelText('Wachtwoord bevestigen'), confirmation);
}

describe('NewPasswordFields', () => {
  it('starts neutral, invalid and with new-password autocomplete', () => {
    const onChange = vi.fn();
    render(<NewPasswordFields onChange={onChange} />);

    expect(screen.getByLabelText('Nieuw wachtwoord')).toHaveAttribute(
      'autocomplete',
      'new-password',
    );
    expect(screen.getByLabelText('Wachtwoord bevestigen')).toHaveAttribute(
      'autocomplete',
      'new-password',
    );
    expect(screen.getByText('Sterkte: nog niets ingevuld')).toBeInTheDocument();
    expect(lastValue(onChange)).toEqual({ password: '', valid: false });
  });

  it('reports valid once a strong password matches its confirmation', async () => {
    const onChange = vi.fn();
    render(<NewPasswordFields onChange={onChange} />);

    await typeBoth(STRONG);

    await waitFor(() => expect(lastValue(onChange)).toEqual({ password: STRONG, valid: true }));
    expect(screen.getByText(/Sterkte: (Goed|Sterk)/)).toBeInTheDocument();
  });

  it('is invalid and says so when the confirmation differs', async () => {
    const onChange = vi.fn();
    render(<NewPasswordFields onChange={onChange} />);

    await typeBoth(STRONG, 'iets anders');

    expect(await screen.findByText('De wachtwoorden komen niet overeen.')).toBeInTheDocument();
    expect(lastValue(onChange).valid).toBe(false);
  });

  it('shows the Dutch advice of each failing check in the checklist', async () => {
    render(<NewPasswordFields onChange={vi.fn()} />);

    await userEvent.type(screen.getByLabelText('Nieuw wachtwoord'), 'password');

    expect(await screen.findByText('Minimaal 12 tekens.')).toBeInTheDocument();
    expect(await screen.findByText(/te makkelijk te raden/)).toBeInTheDocument();
    expect(screen.getAllByText(/^Voldoet niet/).length).toBeGreaterThanOrEqual(2);
  });

  it('flags personal info from the context', async () => {
    render(<NewPasswordFields onChange={vi.fn()} context={{ firstName: 'Fatima' }} />);

    await userEvent.type(screen.getByLabelText('Nieuw wachtwoord'), `${STRONG} fatima`);

    expect(await screen.findByText(/Gebruik niet je naam/)).toBeInTheDocument();
  });

  it('toggles each field between hidden and shown with accessible button names', async () => {
    render(<NewPasswordFields onChange={vi.fn()} />);
    const field = screen.getByLabelText('Nieuw wachtwoord');
    expect(field).toHaveAttribute('type', 'password');

    const [firstToggle] = screen.getAllByRole('button', { name: 'Wachtwoord tonen' });
    await userEvent.click(firstToggle);

    expect(field).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Wachtwoord verbergen' })).toBeInTheDocument();
    expect(screen.getByLabelText('Wachtwoord bevestigen')).toHaveAttribute('type', 'password');
  });

  it('allows pasting into both fields', async () => {
    const onChange = vi.fn();
    render(<NewPasswordFields onChange={onChange} />);

    await userEvent.click(screen.getByLabelText('Nieuw wachtwoord'));
    await userEvent.paste(STRONG);
    await userEvent.click(screen.getByLabelText('Wachtwoord bevestigen'));
    await userEvent.paste(STRONG);

    await waitFor(() => expect(lastValue(onChange).valid).toBe(true));
  });

  it('shows the problems named by the server, including leaked, until the next edit', async () => {
    render(<NewPasswordFields onChange={vi.fn()} serverProblems={['leaked']} />);

    expect(screen.getByTestId('password-server-problems')).toHaveTextContent('bekend datalek');
    await userEvent.type(screen.getByLabelText('Nieuw wachtwoord'), 'x');

    expect(screen.queryByTestId('password-server-problems')).not.toBeInTheDocument();
  });

  it('shows a fallback line for a weak_password answer without problems', () => {
    render(<NewPasswordFields onChange={vi.fn()} serverProblems={[]} />);

    expect(screen.getByTestId('password-server-problems')).toHaveTextContent('niet sterk genoeg');
  });
});
