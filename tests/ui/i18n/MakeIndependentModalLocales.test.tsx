import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import MakeIndependentModal from '@/components/modals/MakeIndependentModal';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the "Gebruikersaccount aanmaken" modal on the pilgrim page. Dutch
// stays word for word; names stay data, isolated in Arabic.

function renderModal(
  mainBookerName: string | null,
  wrapper: Awaited<ReturnType<typeof intlWrapper>>,
) {
  render(
    <MakeIndependentModal
      isOpen
      onClose={vi.fn()}
      pilgrimName="Yusuf Aydin"
      mainBookerName={mainBookerName}
      onSave={vi.fn()}
    />,
    { wrapper },
  );
}

describe('make-independent modal in every language', () => {
  it('keeps the Dutch copy', async () => {
    renderModal('Ali Aydin', await intlWrapper('nl'));

    expect(screen.getByText('Gebruikersaccount aanmaken')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Yusuf Aydin krijgt een eigen account en ontvangt een activatiemail. De pelgrim is daarna niet meer zichtbaar in de app van Ali Aydin.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('E-mailadres')).toBeInTheDocument();
    expect(screen.getByLabelText('Mobiel')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Annuleren' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Opslaan' })).toBeInTheDocument();
  });

  it('keeps the Dutch text without a main booker', async () => {
    renderModal(null, await intlWrapper('nl'));

    expect(
      screen.getByText(
        'Yusuf Aydin krijgt een eigen account en ontvangt een activatiemail. De pelgrim is daarna niet meer zichtbaar in de app van de hoofdboeker.',
      ),
    ).toBeInTheDocument();
  });

  it('keeps the Dutch validation lines', async () => {
    renderModal(null, await intlWrapper('nl'));
    await userEvent.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Vul een e-mailadres in.');
  });

  it('speaks English', async () => {
    renderModal(null, await intlWrapper('en'));

    expect(screen.getByText('Create user account')).toBeInTheDocument();
    expect(screen.getByText('Email address')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter an email address.');
  });

  it('speaks Arabic and isolates the names', async () => {
    renderModal('Ali Aydin', await intlWrapper('ar'));

    expect(screen.getByText('إنشاء حساب مستخدم')).toBeInTheDocument();
    expect(screen.getByText(/⁨Yusuf Aydin⁩/)).toBeInTheDocument();
    expect(screen.getByText(/⁨Ali Aydin⁩/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'إلغاء' })).toBeInTheDocument();
  });
});
