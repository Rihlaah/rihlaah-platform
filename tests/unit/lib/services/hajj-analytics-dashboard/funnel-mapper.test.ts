/* eslint-disable no-magic-numbers -- expected values of the fixture */
import { describe, expect, it } from 'vitest';

import { toFunnel } from '@/lib/services/hajj-analytics-dashboard/funnel-mapper';

import {
  emptySummary,
  eventRow,
  fixtureSummary,
  seasonContent,
  summaryWith,
} from '../../../../stubs/hajj-analytics-summary';

// Card #687: the sign-up funnel, widest row on top, with the drop between rows.

describe('toFunnel', () => {
  it('lists the six steps in order with visitors, share and drop-off', () => {
    const { rows } = toFunnel(fixtureSummary, seasonContent());

    expect(rows.map((row) => [row.label, row.visitors])).toEqual([
      ['Pagina bekeken', 300],
      ['Stappenplan bekeken (stap 1)', 280],
      ['Formulier begonnen', 120],
      ['Pasfoto toegevoegd', 80],
      ['Paspoortkopie toegevoegd', 64],
      ['Aanmelding verstuurd', 55],
    ]);
    expect(rows[0]).toMatchObject({ percentOfVisitors: 100, dropPercentFromPrevious: null });
    expect(rows[2]).toMatchObject({ percentOfVisitors: 40, dropPercentFromPrevious: 57 });
  });

  it('names the biggest drop', () => {
    expect(toFunnel(fixtureSummary, seasonContent()).biggestDrop).toEqual({
      fromLabel: 'Stappenplan bekeken (stap 1)',
      toLabel: 'Formulier begonnen',
      dropPercent: 57,
    });
  });

  it('counts the first step of the season, not a fixed key', () => {
    const season = seasonContent({
      steps: [{ key: 'eigen-stap', number: 1, phase: 1, title: 'Eigen stap' }],
    });
    const summary = summaryWith([
      eventRow({ event_type: 'page_view', visitors: 10 }),
      eventRow({ event_type: 'step_view', step_key: 'eigen-stap', visitors: 8 }),
      eventRow({ event_type: 'step_view', step_key: 'aanmelden', visitors: 1 }),
    ]);

    expect(toFunnel(summary, season).rows[1].visitors).toBe(8);
  });

  it('leaves out the photo row of a hidden document', () => {
    const labels = toFunnel(fixtureSummary, seasonContent({ hasPhotoStep: false })).rows.map(
      (row) => row.label,
    );

    expect(labels).not.toContain('Pasfoto toegevoegd');
    expect(labels).toContain('Paspoortkopie toegevoegd');
  });

  it('leaves out the passport row of a hidden document', () => {
    const labels = toFunnel(fixtureSummary, seasonContent({ hasPassportStep: false })).rows.map(
      (row) => row.label,
    );

    expect(labels).not.toContain('Paspoortkopie toegevoegd');
  });

  it('is all zeros without visitors and names no drop', () => {
    const funnel = toFunnel(emptySummary(), seasonContent());

    expect(funnel.biggestDrop).toBeNull();
    expect(funnel.rows.every((row) => row.visitors === 0 && row.percentOfVisitors === 0)).toBe(
      true,
    );
  });

  it('shows no drop where a row is larger than the one before it', () => {
    const summary = summaryWith([
      eventRow({ event_type: 'page_view', visitors: 10 }),
      eventRow({ event_type: 'step_view', step_key: 'aanmelden', visitors: 12 }),
    ]);

    const { rows, biggestDrop } = toFunnel(summary, seasonContent());

    expect(rows[1].dropPercentFromPrevious).toBe(0);
    expect(biggestDrop?.fromLabel).toBe('Stappenplan bekeken (stap 1)');
  });
});
