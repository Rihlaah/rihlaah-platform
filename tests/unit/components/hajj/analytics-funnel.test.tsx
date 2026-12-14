import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import AnalyticsFunnel from '@/components/hajj/analytics/AnalyticsFunnel';

import { intlRenderers } from '../../../stubs/intl-render';

import type { HajjFunnelView } from '@/lib/services/hajj-analytics-dashboard/analytics-types';

const { render } = intlRenderers();

const FUNNEL: HajjFunnelView = {
  rows: [
    {
      key: 'page',
      label: 'Pagina bekeken',
      visitors: 60,
      percentOfVisitors: 100,
      dropPercentFromPrevious: null,
    },
    {
      key: 'first-step',
      label: 'Stappenplan bekeken',
      visitors: 1,
      percentOfVisitors: 2,
      dropPercentFromPrevious: 98,
    },
    {
      key: 'form',
      label: 'Formulier gestart',
      visitors: 1,
      percentOfVisitors: 2,
      dropPercentFromPrevious: 0,
    },
  ],
  biggestDrop: { fromLabel: 'Pagina bekeken', toLabel: 'Stappenplan bekeken', dropPercent: 98 },
};

describe('AnalyticsFunnel (card #687, booking funnel style)', () => {
  it('renders one list item per step with the visitor text and percentage', () => {
    render(<AnalyticsFunnel funnel={FUNNEL} />);

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(FUNNEL.rows.length);
    expect(within(items[0]).getAllByText('60 bezoekers').length).toBeGreaterThan(0);
    expect(within(items[1]).getAllByText('1 bezoeker').length).toBeGreaterThan(0);
  });

  it('shows the drop to the next step in red and no old "haakt hier af" line', () => {
    render(<AnalyticsFunnel funnel={FUNNEL} />);

    expect(screen.getByText('-98%')).toHaveClass('text-red-500');
    expect(screen.queryByText(/haakt hier af/)).toBeNull();
  });

  it('keeps the biggest-drop callout', () => {
    render(<AnalyticsFunnel funnel={FUNNEL} />);

    expect(screen.getByText(/De meeste bezoekers haken af/)).toBeInTheDocument();
  });
});
