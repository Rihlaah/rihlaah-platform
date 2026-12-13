import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import StandardModal from '@/components/modals/StandardModal';

import { intlWrapper } from '../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// UC-PLAT-246: the cancel-booking modal (a StandardModal) at 390 px.
describe('StandardModal accessibility', () => {
  function renderModal() {
    render(
      <StandardModal isOpen title="Boeking Annuleren" onClose={vi.fn()} showCloseButton={false}>
        <p>Inhoud</p>
      </StandardModal>,
      { wrapper },
    );
  }

  it('gives the close "X" button the accessible name "Sluiten"', () => {
    renderModal();

    expect(screen.getByRole('button', { name: 'Sluiten' })).toBeInTheDocument();
  });

  it('renders the title in the accessible title colour, not the raw yellow', () => {
    renderModal();

    const title = screen.getByRole('heading', { name: 'Boeking Annuleren' });
    expect(title).toHaveClass('text-title');
    expect(title).not.toHaveClass('text-yellow-500');
  });

  it('keeps the panel inside a 390 px viewport (padded backdrop, no side margins)', () => {
    renderModal();

    const panel = screen.getByRole('heading', { name: 'Boeking Annuleren' }).parentElement!;
    expect(panel).toHaveClass('w-full', 'min-w-0', 'overflow-x-hidden', 'p-6', 'sm:p-12');
    expect(panel).not.toHaveClass('mx-4');
    expect(panel.parentElement).toHaveClass('p-4');
  });
});
