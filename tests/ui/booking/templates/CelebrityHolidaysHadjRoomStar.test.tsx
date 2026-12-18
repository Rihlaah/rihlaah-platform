import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { GreenStar } from '@/components/booking/templates/CelebrityHolidaysHadjUi';

// Card #757 (f14): the room star's glyph is 20px wide like live's, so the SVG box is 24px.
describe('GreenStar', () => {
  it('takes the size it is given', () => {
    const { container } = render(<GreenStar className="h-6 w-6" />);
    expect(container.querySelector('svg')?.getAttribute('class')).toContain('h-6 w-6');
  });
});
