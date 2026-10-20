import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import TripCodeLabel from '@/components/organizer/TripCodeLabel';

describe('TripCodeLabel', () => {
  it('shows the generated trip code', () => {
    render(<TripCodeLabel tripCode="UMR20261019083022" />);
    expect(screen.getByText('Reiscode:')).toBeInTheDocument();
    expect(screen.getByText('UMR20261019083022')).toBeInTheDocument();
  });

  it('renders nothing without a code', () => {
    const { container } = render(<TripCodeLabel tripCode={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
