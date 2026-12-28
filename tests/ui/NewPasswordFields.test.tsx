import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import NewPasswordFields from '@/components/forms/NewPasswordFields';

import { intlWrapper } from '../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const STRONG = 'Welkom01!';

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
    render(<NewPasswordFields onChange={onChange} />, { wrapper });

    expect(screen.getByLabelText('Nieuw wachtwoord')).toHaveAttribute(
      'autocomplete',
      'new-password',
    );
    expect(screen.getByLabelText('Wachtwoord bevestigen')).toHaveAttribute(
      'autocomplete',
      'new-password',
    );
    expect(screen.getByText('Je wachtwoord moet bevatten:')).toBeInTheDocument();
    expect(lastValue(onChange)).toEqual({ password: '', valid: false });
  });

  it('reports valid once a strong password matches its confirmation', async () => {
    const onChange = vi.fn();
    render(<NewPasswordFields onChange={onChange} />, { wrapper });

    await typeBoth(STRONG);

    await waitFor(() => expect(lastValue(onChange)).toEqual({ password: STRONG, valid: true }));
  });

  it('is invalid and says so when the confirmation differs', async () => {
    const onChange = vi.fn();
    render(<NewPasswordFields onChange={onChange} />, { wrapper });

    await typeBoth(STRONG, 'iets anders');

    expect(await screen.findByText('De wachtwoorden komen niet overeen.')).toBeInTheDocument();
    expect(lastValue(onChange).valid).toBe(false);
  });

  it('shows the checklist copy and marks each failing requirement', async () => {
    render(<NewPasswordFields onChange={vi.fn()} />, { wrapper });

    await userEvent.type(screen.getByLabelText('Nieuw wachtwoord'), 'password');

    for (const text of [
      'Minimaal 8 tekens',
      'Een hoofdletter',
      'Een kleine letter',
      'Een cijfer',
      'Een symbool (bijvoorbeeld ! ? # @)',
    ]) {
      expect(await screen.findByText(text)).toBeInTheDocument();
    }
    expect(screen.getAllByText(/^Voldoet niet/)).toHaveLength(3);
  });

  it('shows the strength meter as advice and still accepts a weak-scoring password that meets the rule', async () => {
    const onChange = vi.fn();
    render(<NewPasswordFields onChange={onChange} />, { wrapper });
    expect(screen.getByText('Sterkte: nog niets ingevuld')).toBeInTheDocument();

    await typeBoth(STRONG);

    expect(await screen.findByText(/Sterkte: (Zwak|Matig)/)).toBeInTheDocument();
    await waitFor(() => expect(lastValue(onChange)).toEqual({ password: STRONG, valid: true }));
    expect(screen.queryByText(/score/i)).not.toBeInTheDocument();
  });

  it('toggles each field between hidden and shown with accessible button names', async () => {
    render(<NewPasswordFields onChange={vi.fn()} />, { wrapper });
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
    render(<NewPasswordFields onChange={onChange} />, { wrapper });

    await userEvent.click(screen.getByLabelText('Nieuw wachtwoord'));
    await userEvent.paste(STRONG);
    await userEvent.click(screen.getByLabelText('Wachtwoord bevestigen'));
    await userEvent.paste(STRONG);

    await waitFor(() => expect(lastValue(onChange).valid).toBe(true));
  });

  it('shows the problems named by the server, including leaked, until the next edit', async () => {
    render(<NewPasswordFields onChange={vi.fn()} serverProblems={['leaked']} />, { wrapper });

    expect(screen.getByTestId('password-server-problems')).toHaveTextContent('bekend datalek');
    await userEvent.type(screen.getByLabelText('Nieuw wachtwoord'), 'x');

    expect(screen.queryByTestId('password-server-problems')).not.toBeInTheDocument();
  });

  it('shows a fallback line for a weak_password answer without problems', () => {
    render(<NewPasswordFields onChange={vi.fn()} serverProblems={[]} />, { wrapper });

    expect(screen.getByTestId('password-server-problems')).toHaveTextContent(
      'voldoet niet aan de eisen',
    );
  });
});
