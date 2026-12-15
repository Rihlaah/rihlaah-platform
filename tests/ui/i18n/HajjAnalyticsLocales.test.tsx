import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { buildAnalyticsView } from '@/lib/services/hajj-analytics-dashboard/build-analytics-view';
import AnalyticsBlocks from '@/components/hajj/analytics/AnalyticsBlocks';
import { AnalyticsError } from '@/components/hajj/analytics/AnalyticsStates';

import { fixtureSummary, seasonContent } from '../../stubs/hajj-analytics-summary';
import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: the organiser's Hajj analytics in nl, en and ar. The numbers and the dates follow the
// language; the step and phase titles come from the season and stay as they are.

const SEASON = { id: 's1', slug: 'hadj-2027', name: 'Hadj mei 2027', registrationCount: 55 };

async function renderBlocks(locale: 'nl' | 'en' | 'ar') {
  const view = buildAnalyticsView({
    summary: fixtureSummary,
    season: seasonContent(),
    seasons: [SEASON],
    selected: SEASON,
  });
  return render(<AnalyticsBlocks view={view} />, { wrapper: await intlWrapper(locale) });
}

describe('analytics blocks', () => {
  it.each([
    ['nl', 'Aanmeldfunnel', 'Conversie', '18,3%', '300 bezoekers'],
    ['en', 'Registration funnel', 'Conversion', '18.3%', '300 visitors'],
    ['ar', 'مسار التسجيل', 'معدل التحويل', '18.3%', '300 زائر'],
  ] as const)(
    'shows the %s titles and numbers',
    async (locale, funnel, conversion, share, count) => {
      await renderBlocks(locale);

      const funnelBlock = within(screen.getByRole('region', { name: funnel }));
      expect(screen.getByText(conversion)).toBeInTheDocument();
      expect(screen.getByText(share)).toBeInTheDocument();
      expect(funnelBlock.getAllByText(count).length).toBeGreaterThan(0);
    },
  );

  it('translates the funnel steps and the biggest drop in English', async () => {
    await renderBlocks('en');

    const funnel = within(screen.getByRole('region', { name: 'Registration funnel' }));
    expect(funnel.getAllByText('Page viewed').length).toBeGreaterThan(0);
    expect(
      funnel.getByText(
        'Most visitors drop off between ‘Step plan viewed (step 1)’ and ‘Form started’.',
      ),
    ).toBeInTheDocument();
  });

  it('keeps the step titles of the season and translates the phase label', async () => {
    await renderBlocks('ar');

    const progress = within(screen.getByRole('region', { name: 'تقدم خطة الخطوات' }));
    expect(progress.getAllByText(/^المرحلة 1 · /).length).toBeGreaterThan(0);
    expect(progress.getAllByText(/^الخطوة \d+ · /).length).toBeGreaterThan(0);
  });

  it('draws the chart left to right and names the series in Arabic', async () => {
    const { container } = await renderBlocks('ar');

    const chartWrapper = container.querySelector('.recharts-responsive-container')?.parentElement;
    expect(chartWrapper).toHaveAttribute('dir', 'ltr');
    expect(screen.getByText('عرض الأرقام لكل يوم')).toBeInTheDocument();
  });

  it('words the failure state and the retry button', async () => {
    render(<AnalyticsError onRetry={() => undefined} />, { wrapper: await intlWrapper('en') });

    expect(screen.getByText('An error occurred while loading the analytics.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
