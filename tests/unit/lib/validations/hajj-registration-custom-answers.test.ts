import { describe, expect, it } from 'vitest';

import { NO_HAJJ_FEATURES } from '@/lib/types/hajj-season-features';
import { extrasOf, featureAnswerIssues } from '@/lib/validations/hajj-registration-feature-rules';

import type { HajjCustomQuestion } from '@/lib/types/hajj';

const translate = ((key: string) => key) as never;
const QUESTIONS: HajjCustomQuestion[] = [
  { id: 'reason', label: 'Why?', kind: 'text', required: true },
  { id: 'chair', label: 'Chair?', kind: 'yes_no', required: false },
];
const issuesOf = (custom_answers: Record<string, string | boolean> | undefined) =>
  featureAnswerIssues(
    { custom_answers },
    { features: NO_HAJJ_FEATURES, customQuestions: QUESTIONS },
    translate,
  );

describe('custom question answers', () => {
  it('accepts complete answers', () => {
    expect(issuesOf({ reason: 'Mijn vader', chair: true })).toEqual([]);
  });

  it('asks for a required question that is empty or absent', () => {
    expect(issuesOf({ reason: '' })).toEqual([
      { path: 'custom_answers.reason', message: 'customRequired' },
    ]);
    expect(issuesOf(undefined)).toHaveLength(1);
  });

  it('refuses an unknown question and a wrong type', () => {
    const paths = issuesOf({ reason: 'x', other: 'y', chair: 'ja' }).map((issue) => issue.path);
    expect(paths).toEqual(['custom_answers.other', 'custom_answers.chair']);
  });

  it('stores the answers under extras.custom without the empty ones', () => {
    expect(extrasOf({ custom_answers: { reason: 'x', chair: '' } })).toEqual({
      custom: { reason: 'x' },
    });
    expect(extrasOf({})).toEqual({});
  });
});
