/* eslint-disable no-magic-numbers -- expected values of the fixture */
import { describe, expect, it } from 'vitest';

import { toStepProgress } from '@/lib/services/hajj-analytics-dashboard/step-progress-mapper';

import {
  emptySummary,
  eventRow,
  fixtureSummary,
  seasonContent,
  summaryWith,
} from '../../../../stubs/hajj-analytics-summary';

// Card #687: "Voortgang stappenplan", grouped by phase.

describe('toStepProgress', () => {
  it('groups the 11 steps under their phases with the phase titles', () => {
    const { phases } = toStepProgress(fixtureSummary, seasonContent());

    expect(phases.map((phase) => [phase.phase, phase.steps.length])).toEqual([
      [1, 2],
      [2, 5],
      [3, 4],
    ]);
    expect(phases[0].title).toBe('Voorbereiden met {orgName}');
  });

  it('gives each step its opened and completed visitors', () => {
    const second = toStepProgress(fixtureSummary, seasonContent()).phases[0].steps[1];

    expect(second).toMatchObject({
      key: 'documenten-klaarzetten',
      number: 2,
      opened: 190,
      completed: 160,
    });
  });

  it('scales the bars against the visitors of the period', () => {
    const second = toStepProgress(fixtureSummary, seasonContent()).phases[0].steps[1];

    expect(second.openedPercent).toBe(63);
    expect(second.completedPercent).toBe(53);
  });

  it('counts the registration step as done for the larger of "marked done" and "registered"', () => {
    const first = toStepProgress(fixtureSummary, seasonContent()).phases[0].steps[0];

    expect(first.key).toBe('aanmelden');
    expect(first.completed).toBe(55);
  });

  it('keeps the marked-done number when it is larger than the registrations', () => {
    const summary = summaryWith([
      eventRow({ event_type: 'step_complete', step_key: 'aanmelden', visitors: 9 }),
      eventRow({ event_type: 'registration_sent', visitors: 4 }),
    ]);

    expect(toStepProgress(summary, seasonContent()).phases[0].steps[0].completed).toBe(9);
  });

  it('adds up the "where am I" picks and reports "already registered"', () => {
    const progress = toStepProgress(fixtureSummary, seasonContent());

    expect(progress.whereAmIVisitors).toBe(31);
    expect(progress.alreadyRegisteredVisitors).toBe(14);
  });

  it('ignores events of a step the season does not have', () => {
    const summary = summaryWith([
      eventRow({ event_type: 'step_view', step_key: 'verdwenen-stap', visitors: 7 }),
    ]);

    const steps = toStepProgress(summary, seasonContent()).phases.flatMap((phase) => phase.steps);

    expect(steps.every((step) => step.opened === 0)).toBe(true);
  });

  it('falls back to "Fase N" when the season has fewer phase titles than phases', () => {
    const { phases } = toStepProgress(fixtureSummary, seasonContent({ phaseTitles: ['Een'] }));

    expect(phases.map((phase) => phase.title)).toEqual(['Een', 'Fase 2', 'Fase 3']);
  });

  it('is all zeros without visitors', () => {
    const steps = toStepProgress(emptySummary(), seasonContent()).phases.flatMap(
      (phase) => phase.steps,
    );

    expect(steps.every((step) => step.openedPercent === 0 && step.completedPercent === 0)).toBe(
      true,
    );
  });
});
