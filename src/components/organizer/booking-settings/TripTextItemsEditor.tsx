'use client';

import { useTranslations } from 'next-intl';

import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';

import {
  MAX_TEXT_ITEMS,
  MAX_TEXT_LABEL_LENGTH,
  MAX_TEXT_VALUE_LENGTH,
  type ResolvedTripText,
  type TextItemsProblem,
  type TripTextItem,
} from '@/lib/booking-settings/trip-text-items';

// Card #757: the labelled texts of a trip (or of the organisation's defaults) as a list the
// organiser edits row by row: a label, a text, add, remove and reorder. A client site picks a
// text by its label. In view mode it lists "label - text" and marks the organisation's defaults
// the trip does not override. It keeps no state: the parent owns the rows.

export const TEXT_LABELS_LIST_ID = 'trip-text-labels';

interface TripTextItemsEditorProps {
  items: TripTextItem[];
  viewItems: ResolvedTripText[];
  isEditing: boolean;
  suggestions: string[];
  problem: TextItemsProblem | null;
  onChange: (items: TripTextItem[]) => void;
}

const INPUT_CLASSES =
  'min-w-0 rounded-lg border border-yellow-400 px-3 py-2 transition-colors focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400';
const CONTROL_CLASSES =
  'rounded border border-gray-300 bg-white p-1 text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40';

function replaceAt(items: TripTextItem[], index: number, item: TripTextItem): TripTextItem[] {
  return items.map((existing, position) => (position === index ? item : existing));
}

function moveRow(items: TripTextItem[], index: number, direction: -1 | 1): TripTextItem[] {
  const target = index + direction;
  if (target < 0 || target >= items.length) {
    return items;
  }
  const moved = [...items];
  [moved[index], moved[target]] = [moved[target], moved[index]];
  return moved;
}

interface RowProps {
  item: TripTextItem;
  index: number;
  count: number;
  onChange: (item: TripTextItem) => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
}

function RowControls(props: Pick<RowProps, 'index' | 'count' | 'onRemove' | 'onMove'>) {
  const { index, count, onRemove, onMove } = props;
  const translate = useTranslations('trips.detail.bookingSettings.textItems');
  const values = { number: index + 1 };
  return (
    <>
      <button
        type="button"
        className={CONTROL_CLASSES}
        aria-label={translate('moveEarlier', values)}
        disabled={index === 0}
        onClick={() => onMove(-1)}
      >
        <ChevronUp className="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        className={CONTROL_CLASSES}
        aria-label={translate('moveLater', values)}
        disabled={index === count - 1}
        onClick={() => onMove(1)}
      >
        <ChevronDown className="h-4 w-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        className={`${CONTROL_CLASSES} text-red-600`}
        aria-label={translate('remove', values)}
        onClick={onRemove}
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </>
  );
}

function TextRow({ item, index, count, onChange, onRemove, onMove }: RowProps) {
  const translate = useTranslations('trips.detail.bookingSettings.textItems');
  const values = { number: index + 1 };
  return (
    <li className="flex flex-wrap items-center gap-2">
      <input
        type="text"
        list={TEXT_LABELS_LIST_ID}
        value={item.label}
        maxLength={MAX_TEXT_LABEL_LENGTH}
        aria-label={translate('labelAria', values)}
        placeholder={translate('labelPlaceholder')}
        className={`${INPUT_CLASSES} w-48`}
        onChange={(event) => onChange({ ...item, label: event.target.value })}
      />
      <input
        type="text"
        value={item.value}
        maxLength={MAX_TEXT_VALUE_LENGTH}
        aria-label={translate('valueAria', values)}
        placeholder={translate('valuePlaceholder')}
        className={`${INPUT_CLASSES} min-w-48 flex-1`}
        onChange={(event) => onChange({ ...item, value: event.target.value })}
      />
      <RowControls index={index} count={count} onRemove={onRemove} onMove={onMove} />
    </li>
  );
}

function ViewList({ viewItems }: { viewItems: ResolvedTripText[] }) {
  const translate = useTranslations('trips.detail.bookingSettings.textItems');
  if (viewItems.length === 0) {
    return <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">-</p>;
  }
  return (
    <ul className="space-y-1">
      {viewItems.map((item) => (
        <li
          key={item.label}
          className="grid grid-cols-[minmax(8rem,1fr)_2fr] gap-3 border-b border-dashed border-yellow-400 pb-1"
        >
          <span className="text-gray-800">{item.label}</span>
          <span className="text-gray-600">
            {item.value}
            {item.fromOrganization && (
              <span className="ms-2 text-xs text-gray-500">{translate('fromOrganization')}</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function SuggestedLabels({ labels }: { labels: string[] }) {
  return (
    <datalist id={TEXT_LABELS_LIST_ID}>
      {labels.map((label) => (
        <option key={label} value={label} />
      ))}
    </datalist>
  );
}

export default function TripTextItemsEditor(props: TripTextItemsEditorProps) {
  const { items, viewItems, isEditing, suggestions, problem, onChange } = props;
  const translate = useTranslations('trips.detail.bookingSettings.textItems');
  const atLimit = items.length >= MAX_TEXT_ITEMS;
  return (
    <div className="space-y-2">
      <p className="font-bold text-gray-800">{translate('heading')}</p>
      {!isEditing && <ViewList viewItems={viewItems} />}
      {isEditing && (
        <>
          <p className="text-sm text-gray-500">{translate('hint', { max: MAX_TEXT_ITEMS })}</p>
          <SuggestedLabels labels={suggestions} />
          <ul className="space-y-2">
            {items.map((item, index) => (
              <TextRow
                key={index}
                item={item}
                index={index}
                count={items.length}
                onChange={(changed) => onChange(replaceAt(items, index, changed))}
                onRemove={() => onChange(items.filter((_, position) => position !== index))}
                onMove={(direction) => onChange(moveRow(items, index, direction))}
              />
            ))}
          </ul>
          {problem && (
            <p role="alert" className="text-sm text-red-600">
              {translate(`errors.${problem}`, { max: MAX_TEXT_ITEMS })}
            </p>
          )}
          {atLimit && (
            <p className="text-sm text-gray-500">
              {translate('limitReached', { max: MAX_TEXT_ITEMS })}
            </p>
          )}
          <button
            type="button"
            disabled={atLimit}
            className="inline-flex items-center gap-1 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-500"
            onClick={() => onChange([...items, { label: '', value: '' }])}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {translate('add')}
          </button>
        </>
      )}
    </div>
  );
}
