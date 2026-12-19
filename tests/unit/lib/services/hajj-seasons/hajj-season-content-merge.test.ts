import { describe, expect, it } from 'vitest';

import {
  contentListsOf,
  mergeContentLists,
} from '@/lib/services/hajj-seasons/hajj-season-content-merge';

const GUIDE = {
  name: 'Youssef',
  role: 'Reisleider',
  text: 'Regelt de groep.',
  languages: 'NL',
  photo: '',
};
const LISTS = {
  guides: [GUIDE],
  reviews: [{ quote: 'Fijn geregeld.', author: 'Fatima' }],
  days: [{ place: 'Mina', text: 'Dag 1' }],
  questions: [{ id: 'q1', label: 'Rolstoel?', kind: 'yes_no' as const, required: true }],
};

describe('mergeContentLists', () => {
  it('keeps the keys that are not the organiser lists', () => {
    const stored = { hero_title: 'Hadj', team: { extra: 1 } };
    const merged = mergeContentLists(stored, LISTS);
    expect(merged?.hero_title).toBe('Hadj');
    expect(merged?.team).toMatchObject({ extra: 1, reviews: LISTS.reviews });
  });

  it('leaves an empty photo out and removes empty days and questions', () => {
    const stored = { days: [{ place: 'x', text: 'y' }], custom_questions: [{ id: 'old' }] };
    const merged = mergeContentLists(stored, { ...LISTS, days: [], questions: [] });
    expect(merged).not.toHaveProperty('days');
    expect(merged).not.toHaveProperty('custom_questions');
    expect((merged?.team as { guides: object[] }).guides[0]).not.toHaveProperty('photo');
  });

  it('reads back what it wrote', () => {
    const merged = mergeContentLists(null, {
      ...LISTS,
      guides: [{ ...GUIDE, photo: 'https://example.com/a.jpg' }],
    });
    expect(contentListsOf(merged)).toEqual({
      ...LISTS,
      guides: [{ ...GUIDE, photo: 'https://example.com/a.jpg' }],
    });
  });

  it('reads nothing stored as empty lists (default days)', () => {
    expect(contentListsOf(null)).toEqual({ guides: [], reviews: [], days: [], questions: [] });
  });

  it('does not take a photo that is not https', () => {
    const stored = {
      team: { guides: [{ ...GUIDE, photo: 'http://example.com/a.jpg' }], reviews: [] },
    };
    expect(contentListsOf(stored).guides[0].photo).toBe('');
  });
});
