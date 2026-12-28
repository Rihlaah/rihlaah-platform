import { redactText, redactValue } from './redact';

export interface AnswerContent {
  reasonCode: string | null;
  body: unknown;
}

const MAX_ANSWER_LENGTH = 20_000;

function reasonCodeOf(body: unknown): string | null {
  const code = (body as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : null;
}

/** Reads a clone of the answer. Never rejects. */
export async function readAnswerContent(answer: Response | null): Promise<AnswerContent> {
  const text = (await answer?.text().catch(() => '')) ?? '';
  try {
    const body: unknown = JSON.parse(text);
    return { reasonCode: reasonCodeOf(body), body: redactValue(body) };
  } catch {
    return { reasonCode: null, body: redactText(text.slice(0, MAX_ANSWER_LENGTH)) || null };
  }
}
