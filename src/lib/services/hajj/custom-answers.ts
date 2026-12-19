import { mergeSeasonContent } from './resolve-season-content';

import type { HajjCustomQuestionKind } from '@/lib/types/hajj';

// The answers of a registration to the organiser's own questions, next to the question as it is
// worded now. They are stored in `hajj_registrations.extras.custom` by question id; a question that
// was removed from the season later is not listed.

export interface CustomAnswerLine {
  id: string;
  question: string;
  kind: HajjCustomQuestionKind;
  /** null = not answered. */
  answer: string | boolean | null;
}

function storedAnswers(extras: unknown): Record<string, unknown> {
  const custom = (extras as { custom?: unknown } | null | undefined)?.custom;
  return custom && typeof custom === 'object' ? (custom as Record<string, unknown>) : {};
}

export function customAnswersOf(seasonContent: unknown, extras: unknown): CustomAnswerLine[] {
  const answers = storedAnswers(extras);
  return mergeSeasonContent(seasonContent).customQuestions.map((question) => {
    const answer = answers[question.id];
    const given = typeof answer === 'string' || typeof answer === 'boolean' ? answer : null;
    return { id: question.id, question: question.label, kind: question.kind, answer: given };
  });
}
