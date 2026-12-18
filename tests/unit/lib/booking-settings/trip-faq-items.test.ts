import { describe, expect, it } from 'vitest';

import {
  faqGroupsIn,
  normalizeFaqCategory,
  temporaryFaqId,
  toEditableFaqItems,
  toSavedFaqItems,
} from '@/lib/booking-settings/trip-faq-items';

// Card #757: every FAQ question of a trip can carry a free-text group
// (`category`). Loading, editing and saving must keep it.

const makeId = (index: number) => `faq_new_${index}`;

const A_NUMBER = 4;

describe('normalizeFaqCategory', () => {
  it('trims the text', () => {
    expect(normalizeFaqCategory('  Betalen ')).toBe('Betalen');
  });

  it.each([[''], ['   '], [null], [undefined], [A_NUMBER], [{}]])('gives null for %j', (value) => {
    expect(normalizeFaqCategory(value)).toBeNull();
  });
});

describe('toEditableFaqItems', () => {
  it('keeps the category of an item and gives every item an id and an order', () => {
    expect(
      toEditableFaqItems(
        [
          { question: 'Visum?', answer: 'Ja', category: 'Praktisch', order: 3 },
          { id: 'kept', question: 'Betalen?' },
        ],
        makeId,
      ),
    ).toEqual([
      { id: 'faq_new_0', order: 3, question: 'Visum?', answer: 'Ja', category: 'Praktisch' },
      { id: 'kept', order: 2, question: 'Betalen?', answer: '', category: '' },
    ]);
  });

  it('gives an item without a group an empty input value', () => {
    expect(toEditableFaqItems([{ question: 'Q', category: null }], makeId)[0].category).toBe('');
  });

  it.each([[null], [undefined], ['text'], [{}]])('gives an empty list for %j', (faq) => {
    expect(toEditableFaqItems(faq, makeId)).toEqual([]);
  });
});

describe('toSavedFaqItems', () => {
  it('drops the temporary id and keeps the trimmed category', () => {
    expect(
      toSavedFaqItems([
        { id: 'faq_1', order: 1, question: 'Q', answer: 'A', category: ' Begeleiding ' },
      ]),
    ).toEqual([{ order: 1, question: 'Q', answer: 'A', category: 'Begeleiding' }]);
  });

  it('leaves the category out when it is empty', () => {
    const saved = toSavedFaqItems([
      { id: 'a', order: 1, question: 'Q', answer: 'A', category: '  ' },
      { id: 'b', order: 2, question: 'Q', answer: 'A', category: null },
      { id: 'c', order: 3, question: 'Q', answer: 'A' },
    ]);

    expect(saved).toEqual([
      { order: 1, question: 'Q', answer: 'A' },
      { order: 2, question: 'Q', answer: 'A' },
      { order: 3, question: 'Q', answer: 'A' },
    ]);
    expect(saved.every((item) => !('category' in item))).toBe(true);
  });

  it('round-trips an item that already has a category in the database', () => {
    const stored = [{ order: 1, question: 'Q', answer: 'A', category: 'Reisplanning' }];

    expect(toSavedFaqItems(toEditableFaqItems(stored, makeId))).toEqual(stored);
  });
});

describe('faqGroupsIn', () => {
  it('lists each group once, in order of first use', () => {
    expect(
      faqGroupsIn([
        { category: 'Praktisch' },
        { category: ' Betalen ' },
        { category: 'Praktisch' },
        { category: '' },
        {},
      ]),
    ).toEqual(['Praktisch', 'Betalen']);
  });

  it('gives an empty list without items', () => {
    expect(faqGroupsIn([])).toEqual([]);
  });
});

describe('temporaryFaqId', () => {
  it('gives every row of the edit form its own id, none of which is saved', () => {
    const first = temporaryFaqId(0);
    const second = temporaryFaqId(0);

    expect(first).toMatch(/^faq_\d+_0_[a-z0-9]+$/);
    expect(second).not.toBe(first);
  });
});
