import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import BookingWelcomeText from '@/components/booking/BookingWelcomeText';

describe('BookingWelcomeText', () => {
  it('shows the organization welcome text', () => {
    render(<BookingWelcomeText text="Welkom bij onze reis" />);
    expect(screen.getByText('Welkom bij onze reis')).toBeInTheDocument();
  });

  it.each([null, undefined, '', '   '])('renders nothing for an empty text (%j)', (text) => {
    const { container } = render(<BookingWelcomeText text={text} />);
    expect(container).toBeEmptyDOMElement();
  });
});
