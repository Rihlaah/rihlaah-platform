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

export interface ResolvedTripText extends TripTextItem {
  /** True when the trip does not set this label and the organisation's default applies. */
  fromOrganization: boolean;
}

/**
 * The texts of a trip: the organisation's items in their order, a trip item with the same label
 * replacing the value in place, new trip labels after them. Blank results are dropped, which is
 * how a trip hides an organisation default.
 */
export function resolveTripTextsWithSource(
  organizationConfig: unknown,
  tripConfig: unknown,
): ResolvedTripText[] {
  const merged = new Map<string, ResolvedTripText>();
  for (const item of readTextItems(organizationConfig)) {
    merged.set(textLabelKey(item.label), { ...item, fromOrganization: true });
  }
  for (const item of readTextItems(tripConfig)) {
    const key = textLabelKey(item.label);
    merged.set(key, {
      label: merged.get(key)?.label ?? item.label,
      value: item.value,
      fromOrganization: false,
    });
  }
  return [...merged.values()].filter((item) => item.value.length > 0);
}

/** The same texts without the source: what the site API answers. */
export function resolveTripTexts(organizationConfig: unknown, tripConfig: unknown): TripTextItem[] {
  return resolveTripTextsWithSource(organizationConfig, tripConfig).map(({ label, value }) => ({
    label,
    value,
  }));
}

/** The rows of the edit form, as typed: rows without a label are kept until the save. */
export function editableTextItems(config: unknown): TripTextItem[] {
  const stored = asRecord(config)?.text_items;
  if (!Array.isArray(stored)) {
    return [];
  }
  return stored.flatMap((raw) => {
    const record = asRecord(raw);
    if (!record) {
      return [];
    }
    return [
      {
        label: typeof record.label === 'string' ? record.label : '',
        value: typeof record.value === 'string' ? record.value : '',
      },
    ];
  });
}

/** The items a trip sets itself; the organisation's defaults are not copied into the trip. */
export function tripOwnTextItems(tripConfig: unknown): TripTextItem[] {
  return readTextItems(tripConfig);
}

function legacyFieldsOf(items: TripTextItem[]): ConfigRecord {
  return Object.fromEntries(
    Array.from({ length: LEGACY_TEXT_FIELD_COUNT }, (_, index) => [
      `text_field_${index + 1}`,
      items[index]?.value ?? '',
    ]),
  );
}

/**
 * The config to save: clean `text_items` plus `text_field_1..5`. The legacy fields are the first
 * five items; for a trip, pass the organisation's config so that they are the first five
 * effective texts (an older reader takes the trip's config whole and would lose the defaults).
 */
export function withLegacyTextFields(
  config: ConfigRecord,
  organizationConfig?: unknown,
): ConfigRecord {
  const items = readTextItems(config);
  const effective =
    organizationConfig === undefined ? items : resolveTripTexts(organizationConfig, config);
  return { ...config, text_items: items, ...legacyFieldsOf(effective) };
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

/** A save payload with the texts of its dialog config cleaned and the legacy fields derived. */
export function withSavedTextItems<T extends object>(payload: T, organizationConfig: unknown): T {
  const config = asRecord((payload as { modal_config_override?: unknown }).modal_config_override);
  if (!config) {
    return payload;
  }
  const effectiveOrganization = organizationConfig ?? {};
  return {
    ...payload,
    modal_config_override: withLegacyTextFields(config, effectiveOrganization),
  };
}
