import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import TermsHint from '@/components/booking/TermsHint';

import { intlRenderers } from '../../stubs/intl-render';

import { BookButton } from '@/app/(public)/book/[orgSlug]/[tripSlug]/PaymentSection';

const { render } = intlRenderers();

const HINT = 'Ga akkoord met de algemene voorwaarden om te boeken';

function renderBookButton(termsAccepted: boolean) {
  return render(
    <BookButton
      termsAccepted={termsAccepted}
      paymentProvider="online"
      isBooking={false}
      onBook={vi.fn()}
      buttonColor={null}
    />,
  );
}

describe('terms hint next to the Boeken button (card #398)', () => {
  it('shows the hint while the terms are unticked and Boeken is disabled', () => {
    renderBookButton(false);

    expect(screen.getByText(HINT)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Boeken' })).toBeDisabled();
  });

  it('hides the hint and enables Boeken once the terms are ticked', () => {
    renderBookButton(true);

    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Boeken' })).toBeEnabled();
  });

  it('renders nothing for accepted terms', () => {
    const { container } = render(<TermsHint termsAccepted />);
    expect(container).toBeEmptyDOMElement();
  });
});
