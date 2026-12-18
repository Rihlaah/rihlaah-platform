import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { InfoPanel, PhotosPanel } from '@/components/booking/templates/CelebrityHolidaysHadjPanels';

// Card #757: the info and photo tabs match the live Celebrity Hajj trip page.

describe('CelebrityHolidaysHadj PhotosPanel', () => {
  it('shows the trip name as heading above the pictures', () => {
    render(<PhotosPanel imageUrls={['/a.jpg', '/b.jpg']} tripName="Umrah Januari 2027" />);
    expect(screen.getByRole('heading', { name: 'Umrah Januari 2027' })).toBeInTheDocument();
  });

  it('has no heading without a trip name', () => {
    render(<PhotosPanel imageUrls={['/a.jpg']} />);
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('lays the pictures out in 2, 3 and 4 columns', () => {
    const { container } = render(<PhotosPanel imageUrls={['/a.jpg', '/b.jpg']} />);
    const grid = container.querySelector('.grid');
    expect(grid?.className).toContain('grid-cols-2');
    expect(grid?.className).toContain('md:grid-cols-3');
    expect(grid?.className).toContain('min-[1025px]:grid-cols-4');
  });
});

describe('CelebrityHolidaysHadj InfoPanel', () => {
  it('sets the list in 18px type on 27px lines', () => {
    const { container } = render(<InfoPanel longInfo="<ul><li>Reisdatum</li></ul>" />);
    expect((container.firstChild as HTMLElement).className).toContain('text-[18px]');
    expect((container.firstChild as HTMLElement).className).toContain('leading-[27px]');
  });
});
