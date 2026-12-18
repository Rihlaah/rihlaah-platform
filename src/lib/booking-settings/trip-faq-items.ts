// Card #757: a FAQ item of a trip is { order, question, answer } plus an optional
// free-text group in `category` (for example Begeleiding, Betalen, Praktisch), so
// a client site can show a group menu above the questions. The edit form needs a
// key per row and an empty string for a missing group; the saved item has neither
// the key nor an empty category.

export interface TripFaqItem {
  id?: string;
  order?: number;
  question?: string;
  answer?: string;
  category?: string | null;
}

const ID_RADIX = 36;
const ID_RANDOM_START = 2;
const ID_RANDOM_END = 11;

/** A key for a row of the edit form; it is dropped when the FAQ is saved. */
export function newFaqRowId(index: number): string {
  const random = Math.random().toString(ID_RADIX).slice(ID_RANDOM_START, ID_RANDOM_END);
  return `faq_${Date.now()}_${index}_${random}`;
}

/** The trimmed group, or null when there is none. */
export function normalizeFaqCategory(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toEditableFaqItem(
  item: TripFaqItem,
  index: number,
  makeId: (index: number) => string,
): TripFaqItem {
  return {
    id: item.id || makeId(index),
    order: item.order !== undefined ? item.order : index + 1,
    question: item.question || '',
    answer: item.answer || '',
    category: item.category ?? '',
  };
}

/** The stored FAQ as rows of the edit form; every row keeps its group. */
export function toEditableFaqItems(faq: unknown, makeId: (index: number) => string): TripFaqItem[] {
  if (!Array.isArray(faq)) {
    return [];
  }
  return (faq as TripFaqItem[]).map((item, index) => toEditableFaqItem(item, index, makeId));
}

/** The rows of the edit form as stored items: no temporary id, a trimmed group or none. */
export function toSavedFaqItems(items: TripFaqItem[]): Omit<TripFaqItem, 'id'>[] {
  return items.map(({ id: _temporaryId, category, ...rest }) => {
    const group = normalizeFaqCategory(category);
    return group ? { ...rest, category: group } : rest;
  });
}

/** Every group already used by an item, once each, in order of first use. */
export function faqGroupsIn(items: TripFaqItem[]): string[] {
  const groups = items.map((item) => normalizeFaqCategory(item.category));
  return [...new Set(groups.filter((group): group is string => group !== null))];
}
