// Card #757: the labelled texts of a trip. A dialog config (the organisation's defaults or a
// trip's own override) holds `text_items: [{ label, value }]`, so a client site can pick a text
// by its label. The five legacy keys `text_field_1..5` stay in the JSON as the values of the
// first five items, so every older reader keeps working. Reading, merging and saving all go
// through this file.

export interface TripTextItem {
  label: string;
  value: string;
}

export type TextItemsProblem = 'emptyLabel' | 'duplicateLabel' | 'tooMany';

export const MAX_TEXT_ITEMS = 40;
export const MAX_TEXT_LABEL_LENGTH = 60;
export const MAX_TEXT_VALUE_LENGTH = 300;
export const LEGACY_TEXT_FIELD_COUNT = 5;
export const LEGACY_LABEL_PREFIX = 'Text field';

type ConfigRecord = Record<string, unknown>;

function asRecord(value: unknown): ConfigRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as ConfigRecord)
    : null;
}

function trimmedText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Label identity: trimmed, whitespace collapsed, case-insensitive. */
export function textLabelKey(label: string): string {
  return label.trim().replace(/\s+/g, ' ').toLowerCase();
}

function cleanItem(raw: unknown): TripTextItem | null {
  const record = asRecord(raw);
  const label = trimmedText(record?.label).slice(0, MAX_TEXT_LABEL_LENGTH);
  if (!record || label.length === 0) {
    return null;
  }
  return { label, value: trimmedText(record.value).slice(0, MAX_TEXT_VALUE_LENGTH) };
}

function firstOfEachLabel(items: TripTextItem[]): TripTextItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = textLabelKey(item.label);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function legacyItemsOf(config: ConfigRecord): TripTextItem[] {
  return Array.from({ length: LEGACY_TEXT_FIELD_COUNT }, (_, index) => ({
    label: `${LEGACY_LABEL_PREFIX} ${index + 1}`,
    value: trimmedText(config[`text_field_${index + 1}`]),
  }));
}

/** The items of one config: `text_items`, else the legacy fields as "Text field n" items. */
export function readTextItems(config: unknown): TripTextItem[] {
  const record = asRecord(config);
  if (!record) {
    return [];
  }
  const stored = Array.isArray(record.text_items)
    ? record.text_items.map(cleanItem).filter((item): item is TripTextItem => item !== null)
    : legacyItemsOf(record);
  return firstOfEachLabel(stored).slice(0, MAX_TEXT_ITEMS);
}

/**
 * The texts of a trip: the organisation's items in their order, a trip item with the same label
 * replacing the value in place, new trip labels after them. Blank results are dropped, which is
 * how a trip hides an organisation default.
 */
export function resolveTripTexts(organizationConfig: unknown, tripConfig: unknown): TripTextItem[] {
  const merged = new Map<string, TripTextItem>();
  for (const item of readTextItems(organizationConfig)) {
    merged.set(textLabelKey(item.label), item);
  }
  for (const item of readTextItems(tripConfig)) {
    const key = textLabelKey(item.label);
    merged.set(key, { label: merged.get(key)?.label ?? item.label, value: item.value });
  }
  return [...merged.values()].filter((item) => item.value.length > 0);
}

/** The config to save: clean `text_items` plus `text_field_1..5` from the first five items. */
export function withLegacyTextFields(config: ConfigRecord): ConfigRecord {
  const items = readTextItems(config);
  const legacyFields = Object.fromEntries(
    Array.from({ length: LEGACY_TEXT_FIELD_COUNT }, (_, index) => [
      `text_field_${index + 1}`,
      items[index]?.value ?? '',
    ]),
  );
  return { ...config, text_items: items, ...legacyFields };
}

/** The first reason the editor's rows cannot be saved, or null. */
export function findTextItemsProblem(items: TripTextItem[]): TextItemsProblem | null {
  if (items.length > MAX_TEXT_ITEMS) {
    return 'tooMany';
  }
  if (items.some((item) => item.label.trim() === '' && item.value.trim() !== '')) {
    return 'emptyLabel';
  }
  const labels = items.map((item) => textLabelKey(item.label)).filter((key) => key !== '');
  return new Set(labels).size < labels.length ? 'duplicateLabel' : null;
}

/** Every label used in the given configs, once each, in order of first use. */
export function labelsOfTextItems(...configs: unknown[]): string[] {
  const items = configs.flatMap(readTextItems);
  return firstOfEachLabel(items).map((item) => item.label);
}
