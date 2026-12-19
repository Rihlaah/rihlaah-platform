import { mergeSeasonContent } from '@/lib/services/hajj/resolve-season-content';

import type { HajjSeasonContentInput } from '@/lib/validations/hajj-season-content.schema';

// The organiser's lists go into `hajj_seasons.content` next to the keys that are already stored
// there (texts of an earlier version, Celebrity Hajj): only `team`, `days` and `custom_questions` are
// ours, every other key stays as it is.

type Stored = Record<string, unknown>;

function asStored(value: unknown): Stored {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Stored) : {};
}

function withoutEmptyPhoto(guide: HajjSeasonContentInput['guides'][number]) {
  const { photo, ...rest } = guide;
  return photo ? { ...rest, photo } : rest;
}

/** The content to store; null when there is nothing to store and nothing stored. */
export function mergeContentLists(stored: unknown, lists: HajjSeasonContentInput): Stored | null {
  const content = { ...asStored(stored) };
  content.team = {
    ...asStored(content.team),
    guides: lists.guides.map(withoutEmptyPhoto),
    reviews: lists.reviews,
  };
  setOrRemove(content, 'days', lists.days);
  setOrRemove(content, 'custom_questions', lists.questions);
  return content;
}

function setOrRemove(content: Stored, key: string, list: unknown[]): void {
  if (list.length > 0) {
    content[key] = list;
  } else {
    delete content[key];
  }
}

/** The lists as the form holds them, read from the stored content. */
export function contentListsOf(stored: unknown): HajjSeasonContentInput {
  const content = mergeSeasonContent(stored);
  return {
    guides: content.team.guides.map((guide) => ({ ...guide, photo: guide.photo ?? '' })),
    reviews: content.team.reviews,
    days: content.days ?? [],
    questions: content.customQuestions,
  };
}
