import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import TripGuidesCell from '@/components/dashboard/TripGuidesCell';

// Card #604: the trips list "Begeleiders" column for a trip without a guide.
describe('TripGuidesCell', () => {
  it('shows "Nog niet toegewezen" in muted grey without a guide', () => {
    render(<TripGuidesCell guidesInfo={null} />);

    expect(screen.getByText('Nog niet toegewezen')).toHaveClass('text-gray-400');
  });

  it('treats an empty guide name as not assigned', () => {
    render(<TripGuidesCell guidesInfo="  " />);

    expect(screen.getByText('Nog niet toegewezen')).toBeInTheDocument();
  });

  it('shows the guide name in the normal colour', () => {
    render(<TripGuidesCell guidesInfo="Yusuf Bakker" />);

    const name = screen.getByText('Yusuf Bakker');
    expect(name).not.toHaveClass('text-gray-400');
    expect(screen.queryByText('Nog niet toegewezen')).not.toBeInTheDocument();
  });
});
