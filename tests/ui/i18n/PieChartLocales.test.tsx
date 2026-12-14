import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import PieChart from '@/components/dashboard/PieChart';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the empty state of the pie chart on the trip page.

describe('pie chart without data', () => {
  it.each([
    ['nl', 'Geen data beschikbaar'],
    ['en', 'No data available'],
    ['ar', 'لا توجد بيانات'],
  ] as const)('says so in %s', async (locale, text) => {
    render(<PieChart data={[{ label: 'Betaald', value: 0, color: '#000' }]} />, {
      wrapper: await intlWrapper(locale),
    });

    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
