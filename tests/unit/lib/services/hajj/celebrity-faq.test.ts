import { describe, expect, it } from 'vitest';

import { CELEBRITY_FAQ_ITEMS, CELEBRITY_FAQ_TOPICS } from '@/lib/services/hajj/celebrity-faq';
import { CELEBRITY_SEASON_CONTENT } from '@/lib/services/hajj/celebrity-season-content';

// Card #847: the FAQ of the Celebrity Hajj page for 2027.

const QUESTION_COUNT = 32;
const QUESTIONS_PER_TOPIC = {
  registratie: 5,
  account: 7,
  betaling: 6,
  pakketten: 8,
  visum: 4,
  begeleiding: 2,
};

describe('Celebrity Hajj FAQ', () => {
  it('has the six topics of the design with their number of questions', () => {
    expect(CELEBRITY_FAQ_TOPICS.map(({ id, questions }) => [id, questions.length])).toEqual(
      Object.entries(QUESTIONS_PER_TOPIC),
    );
  });

  it('is the FAQ of the season content, as one list of 32 different questions', () => {
    expect(CELEBRITY_SEASON_CONTENT.faq).toBe(CELEBRITY_FAQ_ITEMS);
    expect(new Set(CELEBRITY_FAQ_ITEMS.map((item) => item.question)).size).toBe(QUESTION_COUNT);
  });

  it('shows in bold only what the answer really contains', () => {
    const questions = CELEBRITY_FAQ_TOPICS.flatMap((topic) => topic.questions);
    const withStrongText = questions.filter((item) => item.strongText);
    expect(withStrongText).toHaveLength(1);
    withStrongText.forEach((item) => expect(item.answer).toContain(item.strongText));
  });

  it('says that the packages are live, not that the prices are unknown', () => {
    expect(CELEBRITY_SEASON_CONTENT.price.text).toContain('staan nu live op Nusuk');
    expect(JSON.stringify(CELEBRITY_SEASON_CONTENT)).not.toContain('nog niet bekend');
  });
});
