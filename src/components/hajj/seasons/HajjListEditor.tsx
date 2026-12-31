'use client';

import { useTranslations } from 'next-intl';

import type { ReactNode } from 'react';

// One list of the season form (days, guides, reviews, questions): every item in a box with its own
// remove and move buttons, and one button to add. What an item looks like is up to `renderItem`.

interface HajjListEditorProps<Item> {
  idPrefix: string;
  items: Item[];
  maxItems: number;
  addLabel: string;
  itemTitle: (number: number) => string;
  createItem: () => Item;
  onChange: (items: Item[]) => void;
  renderItem: (item: Item, update: (patch: Partial<Item>) => void, id: string) => ReactNode;
}

function moved<Item>(items: Item[], from: number, to: number): Item[] {
  const copy = [...items];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

const BUTTON_CLASS =
  'rounded border border-gray-300 px-2 py-1 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40';

interface ItemControlsProps<Item> {
  title: string;
  items: Item[];
  index: number;
  onChange: (items: Item[]) => void;
}

function ItemControls<Item>({ title, items, index, onChange }: ItemControlsProps<Item>) {
  const translate = useTranslations('hajj.seasonForm.content.list');
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={BUTTON_CLASS}
          disabled={index === 0}
          onClick={() => onChange(moved(items, index, index - 1))}
        >
          {translate('up')}
        </button>
        <button
          type="button"
          className={BUTTON_CLASS}
          disabled={index === items.length - 1}
          onClick={() => onChange(moved(items, index, index + 1))}
        >
          {translate('down')}
        </button>
        <button
          type="button"
          className={BUTTON_CLASS}
          onClick={() => onChange(items.filter((_, position) => position !== index))}
        >
          {translate('remove')}
        </button>
      </div>
    </div>
  );
}

export default function HajjListEditor<Item>({
  idPrefix,
  items,
  maxItems,
  addLabel,
  itemTitle,
  createItem,
  onChange,
  renderItem,
}: HajjListEditorProps<Item>) {
  const replaceAt = (index: number, patch: Partial<Item>) =>
    onChange(
      items.map((existing, position) =>
        position === index ? { ...existing, ...patch } : existing,
      ),
    );
  return (
    <div className="flex flex-col gap-4">
      {items.map((item, index) => (
        <div
          key={`${idPrefix}-${index}`}
          className="flex flex-col gap-3 rounded-lg border border-gray-200 p-4"
        >
          <ItemControls
            title={itemTitle(index + 1)}
            items={items}
            index={index}
            onChange={onChange}
          />
          {renderItem(item, (patch) => replaceAt(index, patch), `${idPrefix}-${index}`)}
        </div>
      ))}
      <button
        type="button"
        className={`${BUTTON_CLASS} self-start`}
        disabled={items.length >= maxItems}
        onClick={() => onChange([...items, createItem()])}
      >
        {addLabel}
      </button>
    </div>
  );
}
