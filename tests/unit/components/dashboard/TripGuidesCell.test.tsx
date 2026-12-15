import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';

import TripGuidesCell from '@/components/dashboard/TripGuidesCell';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// Card #604: the trips list "Begeleiders" column for a trip without a guide.
describe('TripGuidesCell', () => {
  it('shows "Nog niet toegewezen" in muted grey without a guide', () => {
    render(<TripGuidesCell guidesInfo={null} />, { wrapper });

    expect(screen.getByText('Nog niet toegewezen')).toHaveClass('text-gray-400');
  });

  it('treats an empty guide name as not assigned', () => {
    render(<TripGuidesCell guidesInfo="  " />, { wrapper });

    expect(screen.getByText('Nog niet toegewezen')).toBeInTheDocument();
  });

  it('shows the guide name in the normal colour', () => {
    render(<TripGuidesCell guidesInfo="Yusuf Bakker" />, { wrapper });

    const name = screen.getByText('Yusuf Bakker');
    expect(name).not.toHaveClass('text-gray-400');
    expect(screen.queryByText('Nog niet toegewezen')).not.toBeInTheDocument();
  });
});
